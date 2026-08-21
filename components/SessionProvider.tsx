"use client";

import { createContext, useContext } from "react";
import type { Player } from "@/lib/types";

const Ctx = createContext<Player | null>(null);

export function SessionProvider({ me, children }: { me: Player; children: React.ReactNode }) {
  return <Ctx.Provider value={me}>{children}</Ctx.Provider>;
}

export function useMe(): Player {
  const me = useContext(Ctx);
  if (!me) throw new Error("useMe must be used inside SessionProvider");
  return me;
}
