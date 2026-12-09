import { Head, Slot } from "one";

export default function Layout() {
  return (
    <>
      <Head>
        <title>Onyxia DevTools</title>
        <style>{"body { margin: 0; }"}</style>
      </Head>
      <Slot />
    </>
  );
}
