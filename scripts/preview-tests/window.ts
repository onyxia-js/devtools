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
    await expect(app.getByTestId('preview-field-Step')).toHaveCount(1)
    await app.getByText('Count 2').tap()
    await app.clock.settle()
    await expect(app.getByText('Count 5', { exact: true })).toHaveCount(1)
    await expect(app.getByText('Count 42')).toHaveCount(1)
    await app.getByText('Count 42').tap()
    await app.clock.settle()
    await expect(app.getByText('Count 43')).toHaveCount(1)
    await expect(app.getByText('Counter / Interactive')).toHaveCount(1)
    await expect(app.getByTestId('preview-field-start')).toHaveCount(0)
    await app.getByTestId('preview-field-Step').fill('2')
    await app.clock.settle()
    await app.getByText('Increment', { exact: true }).tap()
    await app.clock.settle()
    await expect(app.getByText('Count 45')).toHaveCount(1)
    await app.getByRole('button', { name: 'Inspect Primary' }).tap()
    await app.clock.settle()
    await expect(app.getByText('Counter / Primary')).toHaveCount(1)
    await app.getByRole('button', { name: 'Revert start' }).tap()
    await app.getByText('Dark', { exact: true }).tap()
    await app.clock.settle()
    await expect(app.getByText('Count 3', { exact: true })).toHaveCount(1)
    await expect(app.getByText('Count 45')).toHaveCount(1)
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
    await expect(app.getByRole('button', { name: 'Keep on top' })).toExist()
    await expect(app.getByText('Count 0')).toExist()
    await app.getByText('Counter · Compare').tap()
    await expect(app.getByText('Count 42')).toExist()
    await app.getByText('Count 42').tap()
    await expect(app.getByText('Counter / Interactive')).toExist()
    await app.getByRole('button', { name: 'Dark' }).tap()
    await expect(app.getByText('Count 43')).toExist()
  },
  { targets: ['macos'] },
)
