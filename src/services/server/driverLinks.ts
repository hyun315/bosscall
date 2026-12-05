import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { writeAudit } from "@/lib/server/audit";
import { notFound } from "@/lib/server/http";
import type { DriverDoc, DriverLinkDoc, MemberDoc, UserDoc } from "@/types/domain";

/**
 * 기사 바로가기 링크 — 로그인·설치 없이 링크 한 번으로 기사 화면에 연결 (2026-12 변경).
 *
 *  - groups/{g}/driverLinks/{driverId} : 사장님만 읽는 원본 링크 (WA로 다시 보내기용)
 *  - driverLinkTokens/{sha256(token)}  : 서버 전용 조회표 (토큰 원문은 저장하지 않음)
 *
 * 링크를 열면 서버가 그 기사 계정의 Firebase 커스텀 토큰을 발급한다 → 기존 보안 규칙·API가 그대로 동작한다.
 * 구글로 연결된 기사는 그 계정 그대로, 아직 연결 전인 기사는 링크 전용 계정(uid: lnk_…)을 새로 만든다.
 */

const LINK_UID_PREFIX = "lnk_";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function newToken(): string {
  return randomBytes(18).toString("base64url"); // 24자, 추측 불가
}

export function isLinkAccount(uid: string | null | undefined): boolean {
  return !!uid && uid.startsWith(LINK_UID_PREFIX);
}

/** 발급·재발급 — 이전 링크는 즉시 무효 */
export async function issueDriverLink(groupId: string, driverId: string, actorId: string): Promise<{ token: string }> {
  const db = adminDb();
  const driverRef = db.doc(`groups/${groupId}/drivers/${driverId}`);
  const linkRef = db.doc(`groups/${groupId}/driverLinks/${driverId}`);
  const token = newToken();
  const now = Date.now();
  await db.runTransaction(async (tx) => {
    const [dSnap, lSnap] = await Promise.all([tx.get(driverRef), tx.get(linkRef)]);
    if (!dSnap.exists || (dSnap.data() as DriverDoc).removedAt) throw notFound("err.driverNotFound");
    if (lSnap.exists) tx.delete(db.doc(`driverLinkTokens/${hashToken((lSnap.data() as DriverLinkDoc).token)}`));
    const link: DriverLinkDoc = { driverId, token, createdAt: now, createdBy: actorId };
    tx.set(linkRef, link);
    tx.set(db.doc(`driverLinkTokens/${hashToken(token)}`), { groupId, driverId, createdAt: now });
    tx.update(driverRef, { quickLinkAt: now, updatedAt: now });
    writeAudit(groupId, { action: "DRIVER_LINK_ISSUED", actorId, targetType: "driver", targetId: driverId }, tx);
  });
  return { token };
}

/** 해제 — 링크 무효화. 링크 전용 계정이면 그 휴대폰의 로그인도 끊는다 */
export async function revokeDriverLink(
  groupId: string,
  driverId: string,
  actorId: string,
  /** 기사 삭제·연결 해제처럼 driver.userId 가 이미 지워진 경우 그 계정 */
  uidHint: string | null = null,
): Promise<void> {
  const db = adminDb();
  const linkRef = db.doc(`groups/${groupId}/driverLinks/${driverId}`);
  const driverRef = db.doc(`groups/${groupId}/drivers/${driverId}`);
  const [lSnap, dSnap] = await Promise.all([linkRef.get(), driverRef.get()]);
  const batch = db.batch();
  if (lSnap.exists) {
    batch.delete(db.doc(`driverLinkTokens/${hashToken((lSnap.data() as DriverLinkDoc).token)}`));
    batch.delete(linkRef);
  }
  if (dSnap.exists) batch.update(driverRef, { quickLinkAt: null, updatedAt: Date.now() });
  await batch.commit();
  const uid = uidHint ?? (dSnap.exists ? (dSnap.data() as DriverDoc).userId : null);
  if (isLinkAccount(uid)) await adminAuth().revokeRefreshTokens(uid as string).catch(() => undefined);
  if (lSnap.exists) {
    await writeAudit(groupId, { action: "DRIVER_LINK_REVOKED", actorId, targetType: "driver", targetId: driverId });
  }
}

/** 링크 열기 → 커스텀 토큰. 유효하지 않으면 notFound */
export async function redeemDriverLink(token: string): Promise<{ customToken: string; groupId: string }> {
  const db = adminDb();
  const tSnap = await db.doc(`driverLinkTokens/${hashToken(token)}`).get();
  if (!tSnap.exists) throw notFound("err.driverLinkInvalid");
  const { groupId, driverId } = tSnap.data() as { groupId: string; driverId: string };
  const driverRef = db.doc(`groups/${groupId}/drivers/${driverId}`);
  const dSnap = await driverRef.get();
  if (!dSnap.exists || (dSnap.data() as DriverDoc).removedAt) throw notFound("err.driverLinkInvalid");
  const driver = dSnap.data() as DriverDoc;

  let uid = driver.userId;
  if (!uid) {
    // 아직 연결 전 → 링크 전용 계정 생성 + 기사로 연결 (acceptInvite 와 같은 결과)
    uid = `${LINK_UID_PREFIX}${driverId}`;
    await adminAuth()
      .createUser({ uid, displayName: driver.displayName })
      .catch((e: { code?: string }) => {
        if (e.code !== "auth/uid-already-exists") throw e;
      });
    const linkUid = uid;
    const now = Date.now();
    await db.runTransaction(async (tx) => {
      const userRef = db.doc(`users/${linkUid}`);
      const memberRef = db.doc(`groups/${groupId}/members/${linkUid}`);
      const [d2, uSnap] = await Promise.all([tx.get(driverRef), tx.get(userRef)]);
      const cur = d2.data() as DriverDoc;
      if (cur.userId && cur.userId !== linkUid) return; // 그 사이 구글로 연결됨 — 그 계정을 쓴다
      if (!uSnap.exists) {
        const user: UserDoc = {
          id: linkUid,
          name: driver.displayName,
          email: null,
          phone: driver.phone,
          avatarUrl: null,
          activeGroupId: groupId,
          groupIds: [groupId],
          notificationPrefs: { callUpdates: true, workEvents: true },
          locale: "id",
          createdAt: now,
          updatedAt: now,
        };
        tx.set(userRef, user);
      } else {
        tx.update(userRef, { groupIds: FieldValue.arrayUnion(groupId), activeGroupId: groupId, updatedAt: now });
      }
      const member: MemberDoc = {
        id: linkUid,
        groupId,
        userId: linkUid,
        role: "DRIVER",
        status: "ACTIVE",
        displayName: driver.displayName,
        avatarUrl: null,
        phone: driver.phone,
        driverId,
        createdAt: now,
      };
      tx.set(memberRef, member);
      tx.update(driverRef, { userId: linkUid, status: cur.status === "INACTIVE" ? "OFF_DUTY" : cur.status, updatedAt: now });
      writeAudit(groupId, { action: "DRIVER_LINK_CONNECTED", actorId: linkUid, targetType: "driver", targetId: driverId }, tx);
    });
    const fresh = (await driverRef.get()).data() as DriverDoc;
    uid = fresh.userId ?? linkUid;
  } else {
    // 이미 연결된 계정 — 이 그룹을 기본 화면으로
    await db
      .doc(`users/${uid}`)
      .update({ activeGroupId: groupId, updatedAt: Date.now() })
      .catch(() => undefined);
  }

  const customToken = await adminAuth().createCustomToken(uid, { viaDriverLink: true });
  return { customToken, groupId };
}
