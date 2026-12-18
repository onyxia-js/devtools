import { expect, open, test } from 'one/test'
test(
  'comparison isolates props, tweaks and state and resets each example',
  async () => {
    const app = await open({ path: '/', width: 1160, height: 760 })
    await app.clock.settle()
    await expect(app.getByText('Count 0')).toHaveCount(1)
    await app.getByTestId('preview-field-start').fill('2')
    await app.getByTestId('preview-field-Step').fill('3')
    await app.getByText('Counter · Compare').tap()
    await app.clock.settle()
    await expect(app.getByText('Count 42')).toHaveCount(1)
    await app.getByText('Count 2').tap()
    await app.clock.settle()
    await expect(app.getByText('Count 5', { exact: true })).toHaveCount(1)
    await expect(app.getByText('Count 42')).toHaveCount(1)
    await app.getByText('Count 42').tap()
    await app.clock.settle()
    await expect(app.getByText('Count 43')).toHaveCount(1)
    await app.getByText('Reset').tap()
    await app.clock.settle()
    await expect(app.getByText('Count 0')).toHaveCount(1)
    await expect(app.getByText('Count 42')).toHaveCount(1)
    await app.getByText('SaveButton · Compare').tap()
    await app.clock.settle()
    await expect(app.getByText('Save changes and return to workspace')).toHaveCount(1)
  },
  { targets: ['headless'] },
)

test(
  'macOS opens the component window and mounts the comparison',
  async () => {
    const app = await open('/')
    await expect(app.getByRole('window', { name: 'Component Previews' })).toExist()
    await expect(app.getByText('Count 0')).toExist()
    await app.getByText('Counter · Compare').tap()
    await expect(app.getByText('Count 42')).toExist()
  },
  { targets: ['macos'] },
)
