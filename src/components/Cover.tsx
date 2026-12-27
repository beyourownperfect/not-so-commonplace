import type { Art } from '../art/drawings';

/** A drawn cover. With `title` it reads as a magazine cover, without it as a picture. */
export function Cover({
  art,
  title,
  note,
  size = 'md',
  ratio = 'aspect-[3/4]',
}: {
  art: Art;
  title?: string;
  note?: string;
  size?: 'sm' | 'md' | 'lg';
  ratio?: string;
}) {
  const long = (title?.length ?? 0) > 16;
  const twoLines = /\S\/\S/.test(title ?? '') && (title?.length ?? 0) > 10;
  const text =
    size === 'lg'
      ? long
        ? 'text-[34px] sm:text-[40px]'
        : 'text-[44px] sm:text-[52px]'
      : size === 'sm'
        ? 'text-[16px]'
        : long || twoLines
          ? 'text-[18px]'
          : 'text-[21px]';
  return (
    <span className={`relative block w-full overflow-hidden ${ratio}`} style={{ color: art.ink }}>
      <svg
        aria-hidden="true"
        viewBox="0 0 240 320"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 h-full w-full"
        dangerouslySetInnerHTML={{ __html: art.svg }}
      />
      {title && (
        <span
          className={`absolute flex flex-col gap-0.5 [overflow-wrap:anywhere] ${
            size === 'lg' ? 'inset-x-6 top-5' : 'left-3 right-2 top-2.5'
          }`}
        >
          <span className={`font-hand leading-[1.1] ${text}`}>{title.replace(/\//g, '/\u200b')}</span>
          {note && <span className="text-[14px]">{note}</span>}
        </span>
      )}
    </span>
  );
}
