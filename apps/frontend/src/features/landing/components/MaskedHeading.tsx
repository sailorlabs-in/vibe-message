import React from 'react';

export interface MaskedHeadingProps {
  as?: 'h1' | 'h2' | 'h3';
  id?: string;
  className?: string;
  /** Opt in to the scroll reveal. The hero h1 sets false and animates on load. */
  reveal?: boolean;
  /** Plain text only: it is split into words for the mask-rise reveal. */
  children: string;
}

/**
 * A heading whose words can rise out of a mask. Screen readers get the real text once
 * (sr-only); the split copy is aria-hidden. Each word sits in an inline-block mask padded
 * by 0.14em (and pulled back by the same negative margin) so serif ascenders and
 * descenders are never clipped and the line height does not change.
 *
 * `data-reveal-heading` marks it for the scroll reveal in useLandingReveal; the hero
 * animates its own h1 on load instead.
 */
export const MaskedHeading: React.FC<MaskedHeadingProps> = ({
  as: Tag = 'h2',
  id,
  className,
  reveal = true,
  children,
}) => {
  const words = children.split(' ');
  return (
    <Tag id={id} className={className} data-reveal-heading={reveal ? '' : undefined}>
      <span className="sr-only">{children}</span>
      <span aria-hidden>
        {words.map((word, i) => (
          <React.Fragment key={i}>
            <span
              data-word-mask
              className="-my-[0.14em] inline-block overflow-hidden py-[0.14em] align-top"
            >
              <span data-word className="inline-block will-change-transform">
                {word}
              </span>
            </span>
            {i < words.length - 1 && ' '}
          </React.Fragment>
        ))}
      </span>
    </Tag>
  );
};
