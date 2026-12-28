/** The fields of a form. `undefined` leaves one out. */
export type FormFields = Readonly<Record<string, string | undefined>>;

/** A form as a browser sends it, with a file named `receipt` or without. */
export function formOf(
  fields: FormFields,
  file?: { content: Uint8Array; name?: string },
): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    if (value !== undefined) {
      form.set(name, value);
    }
  }
  if (file !== undefined) {
    form.set('receipt', new Blob([new Uint8Array(file.content)]), file.name ?? 'receipt.png');
  }
  return form;
}
