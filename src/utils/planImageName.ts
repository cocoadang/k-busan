export function planImageName(sourceFileName: string): string {
  return sourceFileName.replace(/\.(?:jpe?g|jfif|png)(?:\.webp)?$/i, '.webp');
}
