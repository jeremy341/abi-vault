import AuthEntryPage from "@/components/auth/AuthEntryPage";

export default async function Page({ params, searchParams }: {
  params: Promise<{ "sign-in"?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [route, query] = await Promise.all([params, searchParams]);
  return <AuthEntryPage mode="sign-in" steps={route["sign-in"]} query={query} />;
}
