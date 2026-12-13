/** One place for the product's name and words. Formats and file ids keep their old names for compatibility. */
export const APP_NAME = 'Scripta';
export const SLOGAN = 'Spoken words fly away, written ones stay.';
export const DESCRIPTION =
  'Speak a thought and Scripta writes it down: transcribed on your phone, sorted into tasks, calls, ideas and things to remember, and kept in sync with your computer, encrypted.';

/** GitHub Pages address of the website for a repository "owner/name". */
export function siteUrlFor(repo: string): string {
  const [owner = '', name = ''] = repo.split('/');
  return `https://${owner.toLowerCase()}.github.io/${name}`;
}
