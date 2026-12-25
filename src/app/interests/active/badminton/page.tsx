import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { live } from "@/components/interests/Items";
import RacketViewer from "@/components/rackets/RacketViewer";
import { activities } from "@/data";

export const metadata: Metadata = { title: "Badminton | Anthony Lam" };

export default function BadmintonPage() {
  const badminton = live(activities).find((a) => a.id === "badminton");
  if (!badminton) notFound();

  return <RacketViewer title={badminton.title} description={badminton.description} />;
}
