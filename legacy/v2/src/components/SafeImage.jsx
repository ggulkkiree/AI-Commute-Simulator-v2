import { useEffect, useState } from 'react';

function SafeImage({
  src,
  label = '',
  className = '',
  fallbackClassName = '',
  fallbackContent = null,
  decorative = false,
}) {
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    setHasFailed(false);
  }, [src]);

  if (hasFailed) {
    return (
      <div
        className={fallbackClassName}
        role={decorative || !label ? undefined : 'img'}
        aria-label={decorative || !label ? undefined : label}
        aria-hidden={decorative ? 'true' : undefined}
      >
        {fallbackContent ? (
          <span aria-hidden="true">{fallbackContent}</span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt=""
      role={decorative || !label ? undefined : 'img'}
      aria-label={decorative || !label ? undefined : label}
      aria-hidden={decorative ? 'true' : undefined}
      className={className}
      onError={() => setHasFailed(true)}
      decoding="async"
      draggable="false"
    />
  );
}

export default SafeImage;
