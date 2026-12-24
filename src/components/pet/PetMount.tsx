"use client";

import dynamic from "next/dynamic";
import { usePetPreference } from "./preferences";

const Pet = dynamic(() => import("./Pet"), { ssr: false });

export default function PetMount() {
  const { species, coat, enabled, talk } = usePetPreference();
  return enabled ? <Pet key={`${species}-${coat}`} species={species} coat={coat} talk={talk} /> : null;
}
