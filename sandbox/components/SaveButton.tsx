export function SaveButton({
  children,
  disabled,
  variant,
  onSave,
}: {
  children: string
  disabled: boolean
  variant: 'primary' | 'secondary'
  onSave: () => void
}) {
  return (
    <button
      disabled={disabled}
      onClick={onSave}
      style={{
        backgroundColor: variant === 'primary' ? '#2354bb' : '#505969',
        color: 'white',
        padding: 12,
        borderRadius: 6,
      }}
    >
      {children}
    </button>
  )
}
