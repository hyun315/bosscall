"use client";
import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { signInWithCustomToken } from "firebase/auth";
import { EmptyState, LoadingState } from "@/components/common/States";
import { IconLink } from "@/components/brand/Icons";
import { clientAuth } from "@/lib/firebase/client";
import { useSession } from "@/hooks/useSession";
import { useI18n } from "@/i18n/client";

/**
 * 기사 바로가기 링크 — /d/{token}
 * 구글 로그인·앱 설치 없이 링크를 여는 것만으로 기사 화면에 연결한다.
 * 링크 미리보기 로봇은 이 화면의 스크립트를 실행하지 않으므로 연결되지 않는다.
 */
export default function DriverLinkPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? "";
  const router = useRouter();
  const { status } = useSession();
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    void (async () => {
      try {
        const res = await fetch("/api/driver-link", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-BossCall-Locale": "id" },
          body: JSON.stringify({ token }),
          cache: "no-store",
        });
        const data = (await res.json().catch(() => null)) as
          | { customToken?: string; error?: { message?: string } }
          | null;
        if (!res.ok || !data?.customToken) throw new Error(data?.error?.message ?? t("qlink.failTitle"));
        await signInWithCustomToken(clientAuth(), data.customToken);
        setSignedIn(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : t("qlink.failTitle"));
      }
    })();
  }, [token, t]);

  // 세션(기사 소속)이 준비되면 기사 홈으로
  useEffect(() => {
    if (signedIn && status === "ready") router.replace("/home");
  }, [signedIn, status, router]);

  if (error) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5">
        <EmptyState icon={<IconLink className="h-7 w-7" />} title={t("qlink.failTitle")} description={error} />
      </main>
    );
  }
  return <LoadingState full label={t("qlink.opening")} />;
}
