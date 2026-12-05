"use client";
import { useState } from "react";
import { Button } from "@/components/common/Button";
import { ConfirmModal } from "@/components/common/ConfirmModal";
import { useToast } from "@/components/common/Toast";
import { useLiveDoc } from "@/hooks/useLive";
import { toWhatsAppNumber } from "@/lib/format";
import { formatDate, formatTime } from "@/lib/time";
import { issueDriverLink, revokeDriverLink } from "@/services/client/actions";
import { errorMessage } from "@/services/client/api";
import { useI18n } from "@/i18n/client";
import { translate } from "@/i18n/index";
import type { DriverDoc, DriverLinkDoc } from "@/types/domain";

/** 기사 바로가기 링크 주소 — 지금 열린 앱 주소 기준 */
export function driverLinkUrl(token: string): string {
  return `${window.location.origin}/d/${token}`;
}

/** 기사에게 보낼 WA 주소 — 기사 번호가 있으면 그 대화창, 없으면 대화 상대 고르기. 문구는 인도네시아어 */
export function driverWaHref(driver: Pick<DriverDoc, "displayName" | "phone">, lines: string[]): string {
  const text = encodeURIComponent(lines.join("\n"));
  return driver.phone ? `https://wa.me/${toWhatsAppNumber(driver.phone)}?text=${text}` : `https://wa.me/?text=${text}`;
}

/**
 * 사장님용 — 기사 바로가기 링크 발급·WA로 보내기·재발급·해제 (2026-12, 설치·로그인 부담 없애기)
 * WA 전송은 사장님 휴대폰의 WhatsApp을 여는 것뿐이라 비용이 들지 않는다 (WhatsApp Business API 미사용).
 */
export function DriverQuickLinkCard({ groupId, driver, tz }: { groupId: string; driver: DriverDoc; tz: string }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const link = useLiveDoc<DriverLinkDoc>(`groups/${groupId}/driverLinks/${driver.id}`).data;
  const [busy, setBusy] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  const issue = async (reissue: boolean) => {
    setBusy(true);
    try {
      await issueDriverLink(groupId, driver.id);
      if (reissue) toast(t("qlink.reissued"), "success");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    setBusy(true);
    try {
      await revokeDriverLink(groupId, driver.id);
      toast(t("qlink.revoked"), "success");
      setConfirmRevoke(false);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const url = link ? driverLinkUrl(link.token) : "";
  const waLines = [
    translate("id", "qlink.waMsg", { name: driver.displayName }),
    url,
    "",
    translate("id", "qlink.homeTip"),
  ];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast(t("invite.copied"), "success");
    } catch {
      toast(t("invite.copyFailed"), "error");
    }
  };

  return (
    <div className="card space-y-3 p-4">
      <p className="text-[15px] font-semibold text-ink">{t("qlink.title")}</p>
      <p className="text-sm leading-relaxed text-ink-sub">{t("qlink.hint")}</p>
      {!link ? (
        <Button block loading={busy} onClick={() => void issue(false)}>
          {t("qlink.make")}
        </Button>
      ) : (
        <>
          <div className="rounded-btn border border-line bg-bg px-4 py-3">
            <p className="break-all text-sm font-medium text-ink">{url}</p>
            <p className="mt-1 text-xs text-ink-sub">
              {t("qlink.active", { time: `${formatDate(link.createdAt, tz, locale)} ${formatTime(link.createdAt, tz)}` })}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <a
              href={driverWaHref(driver, waLines)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[48px] items-center justify-center rounded-btn bg-[#0E7A52] px-4 font-semibold text-white active:brightness-95"
            >
              {t("qlink.sendWa")}
            </a>
            <Button variant="secondary" size="md" onClick={() => void copy()}>
              {t("qlink.copy")}
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" size="md" loading={busy} onClick={() => void issue(true)}>
              {t("qlink.reissue")}
            </Button>
            <Button variant="ghost" size="md" disabled={busy} onClick={() => setConfirmRevoke(true)}>
              {t("qlink.revoke")}
            </Button>
          </div>
        </>
      )}
      <ConfirmModal
        open={confirmRevoke}
        title={t("qlink.revoke")}
        message={t("qlink.revokeConfirm")}
        confirmLabel={t("qlink.revoke")}
        tone="danger"
        loading={busy}
        onConfirm={() => void revoke()}
        onCancel={() => setConfirmRevoke(false)}
      />
    </div>
  );
}
