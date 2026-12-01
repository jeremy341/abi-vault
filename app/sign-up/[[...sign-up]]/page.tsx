import AuthEntryPage from "@/components/auth/AuthEntryPage";

export default async function Page({ params, searchParams }: {
  params: Promise<{ "sign-up"?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [route, query] = await Promise.all([params, searchParams]);
  return <AuthEntryPage mode="sign-up" steps={route["sign-up"]} query={query} />;
}
