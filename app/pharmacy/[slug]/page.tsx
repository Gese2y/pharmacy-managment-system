import { Landing } from "../../../components/landing";

export const metadata = {
  title: "Pharmacy",
  description: "Pharmacy services, locations and contact information.",
  robots: { index: false, follow: false },
};

export default async function PharmacyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <Landing key={slug} slug={slug} design={1} />;
}
