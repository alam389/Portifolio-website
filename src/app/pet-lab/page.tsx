import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Pet lab", robots: { index: false } };

export default async function PetLabPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const { default: PetLab } = await import("@/components/pet/PetLab");
  return <PetLab />;
}
