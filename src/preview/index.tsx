import { createContext, createElement, useContext, type ComponentType } from 'react'

export function preview<P extends object>(
  Component: ComponentType<P>,
  options?: Partial<Record<keyof P, readonly (string | number)[]>>,
) {
  return (props: P) =>
    Object.assign(
      function Instance() {
        return createElement(Component, props)
      },
      { preview: { Component, props, options } },
    )
}

export const PreviewContext = createContext<{
  log: (message: string) => void
  register: (name: string, run: () => void) => () => void
} | null>(null)
export function usePreview() {
  const scope = useContext(PreviewContext)
  if (!scope) throw Error('Missing preview scope')
  return scope
}

export const devtoolsModule = { previews: true } as const
