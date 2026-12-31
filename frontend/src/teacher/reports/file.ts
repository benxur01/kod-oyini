import type { Download } from '../../api/http';

/** Faylni brauzerning o'zi saqlaydi: token havolaga chiqmaydi. */
export function saveFile({ name, content }: Download): void {
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
