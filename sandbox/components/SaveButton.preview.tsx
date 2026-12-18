import { preview } from '@onyxia-js/devtools/preview'
import { SaveButton } from './SaveButton'

const button = preview(SaveButton, { variant: ['primary', 'secondary'] })
const onSave = () => console.info('Preview saved')
export const Primary = button({
  children: 'Save changes',
  variant: 'primary',
  disabled: false,
  onSave,
})
export const LongLabel = button({
  children: 'Save changes and return to workspace',
  variant: 'secondary',
  disabled: false,
  onSave,
})
export const Disabled = button({ children: 'Saving…', variant: 'primary', disabled: true, onSave })
