import type { ReactNode } from 'react'
export default function Setup({ children }: { children: ReactNode }) {
  return <section style={{ padding: 20 }}>{children}</section>
}
