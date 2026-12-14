import type { CutHint, Remark } from '@roomwise/calc-engine';
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { axe } from 'vitest-axe';
import { useDraft } from '@/stores/draft';
import { categoryIds, productIds } from '@/test/fixtures/catalog';
import { makeCuts } from '@/test/fixtures/cuts';
import { makeInteriorDraft } from '@/test/fixtures/draft';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../../messages/en.json';
import uk from '../../../../../messages/uk.json';
import { CutRemarks } from './CutRemarks';

const catalogs = { en, uk };
const livingId = '00000000-0000-4000-8000-000000000301';

const problem: Remark = (() => {
  const remark =
    makeCuts('heatedLaminate').rooms[0]?.constructions[0]?.remarks[0];
  if (!remark) {
    throw new Error('fixture has no remark');
  }
  return remark;
})();

const hint: Remark = {
  ...problem,
  number: 2,
  severity: 'HINT',
  replacement: undefined,
};

const neutral: CutHint = {
  ruleId: 'rule-neutral',
  layerKey: 'screed',
  message: {
    uk: {
      title: 'Стяжка',
      text: 'Дайте стяжці висохнути.',
      suggestion: 'Перевірте вологість.',
    },
    en: {
      title: 'Screed',
      text: 'Let the screed dry.',
      suggestion: 'Check the moisture.',
    },
  },
};

function formatDelta(
  _categoryId: string,
  { deltaCents }: { deltaCents: number },
) {
  return `+$${(deltaCents / 100).toFixed(2)}`;
}

function renderRemarks(
  remarks: Remark[],
  hints: CutHint[] = [],
  options: Parameters<typeof renderWithProviders>[1] = {},
) {
  return renderWithProviders(
    <CutRemarks
      idPrefix="cut"
      roomClientId={livingId}
      categoryId={categoryIds.floor}
      remarks={remarks}
      hints={hints}
      size="mobile"
      formatDelta={formatDelta}
    />,
    options,
  );
}

describe('CutRemarks', () => {
  beforeEach(() => {
    useDraft.setState({ ...makeInteriorDraft(), revision: 1 });
  });

  it.each(forEachLocale)(
    'shows the remark number, text and suggestion in %s',
    (locale) => {
      renderRemarks([problem], [], { locale });
      const message = problem.messages[0]?.[locale];
      const remark = document.getElementById('cut-remark-1');

      expect(remark).not.toBeNull();
      expect(remark).toHaveTextContent(message?.title ?? '');
      expect(remark).toHaveTextContent(message?.text ?? '');
      expect(remark).toHaveTextContent(message?.suggestion ?? '');
      expect(remark).toHaveTextContent(/^1/);
    },
  );

  it('keeps several messages of one remark under the same number', () => {
    const message = problem.messages[0];
    if (!message) {
      throw new Error('fixture has no message');
    }
    renderRemarks([{ ...problem, messages: [message, message] }], [], {
      locale: 'en',
    });

    expect(document.querySelectorAll('[id^="cut-remark-"]')).toHaveLength(1);
    expect(screen.getAllByText(message.en.suggestion)).toHaveLength(2);
  });

  it('replaces the covering from the button', async () => {
    renderRemarks([problem], [], { locale: 'en' });
    const delta = formatDelta('', {
      deltaCents: problem.replacement?.deltaCents ?? 0,
    });
    const button = await screen.findByRole('button', {
      name: en.CutRemarks.replace
        .replace('{name}', 'Stone Grey Porcelain Tile')
        .replace('{delta}', delta),
    });

    fireEvent.click(button);

    const room = useDraft
      .getState()
      .rooms.find((item) => item.clientId === livingId);
    expect(room?.selections[categoryIds.floor]?.productId).toBe(
      productIds.tile,
    );
  });

  it('shows only the suggestion when there is no replacement', () => {
    renderRemarks([{ ...problem, replacement: undefined }], [], {
      locale: 'en',
    });

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(
      screen.getByText(problem.messages[0]?.en.suggestion ?? ''),
    ).toBeInTheDocument();
  });

  it('shows a hint remark differently from a problem', () => {
    renderRemarks([problem, hint]);
    const items = screen.getAllByTestId('cut-remark');

    expect(items[0]).toHaveAttribute('data-severity', 'PROBLEM');
    expect(items[1]).toHaveAttribute('data-severity', 'HINT');
    expect(items[1]?.className).not.toBe(items[0]?.className);
  });

  it('shows neutral hints without a number', () => {
    renderRemarks([], [neutral], { locale: 'en' });
    const item = screen.getByTestId('cut-hint');

    expect(item).toHaveTextContent(neutral.message.en.text);
    expect(item).not.toHaveTextContent(/^\d/);
    expect(within(item).queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders nothing without remarks and hints', () => {
    renderRemarks([], []);

    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  describe('accessibility', () => {
    it.each(forEachLocale)('has no violations in %s', async (locale) => {
      const { container } = renderRemarks([problem, hint], [neutral], {
        locale,
      });
      await screen.findByRole('button');

      expect(
        await axe(container, { rules: { region: { enabled: false } } }),
      ).toHaveNoViolations();
    });
  });
});
