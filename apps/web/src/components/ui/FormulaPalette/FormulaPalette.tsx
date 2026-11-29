import { type MouseEvent, useCallback, useId } from 'react';
import { cx } from '@/lib/cx';
import styles from './FormulaPalette.module.css';

export type FormulaPaletteItem = {
  token: string;
  label: string;
  hint: string;
  caretBack?: number;
};

export type FormulaPaletteGroup = {
  title: string;
  items: FormulaPaletteItem[];
};

export type FormulaPaletteProps = {
  groups: FormulaPaletteGroup[];
  onInsert: (token: string, caretBack?: number) => void;
  className?: string;
};

function keepFocus(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
}

export function FormulaPalette({
  groups,
  onInsert,
  className,
}: FormulaPaletteProps) {
  const id = useId();

  const handleClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const { token, caretBack } = event.currentTarget.dataset;
      if (token !== undefined) {
        onInsert(
          token,
          caretBack === undefined ? undefined : Number(caretBack),
        );
      }
    },
    [onInsert],
  );

  return (
    <div className={cx(styles.root, className)}>
      {groups.map((group, groupIndex) => {
        const titleId = `${id}-${groupIndex}`;
        return (
          <section
            key={group.title}
            className={styles.group}
            aria-labelledby={titleId}
          >
            <h3 id={titleId} className={styles.title}>
              {group.title}
            </h3>
            <ul className={styles.list}>
              {group.items.map((item, itemIndex) => (
                <li key={item.token}>
                  <button
                    type="button"
                    className={styles.item}
                    aria-describedby={`${titleId}-${itemIndex}`}
                    onMouseDown={keepFocus}
                    data-token={item.token}
                    data-caret-back={item.caretBack}
                    onClick={handleClick}
                  >
                    <span className={styles.label}>{item.label}</span>
                    <code className={styles.token}>{item.token}</code>
                  </button>
                  <span id={`${titleId}-${itemIndex}`} className={styles.hint}>
                    {item.hint}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
