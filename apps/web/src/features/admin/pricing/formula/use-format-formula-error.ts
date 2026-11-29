import type { FormulaError } from '@roomwise/calc-engine';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

const FRAGMENT_LENGTH = 20;
const FRAGMENT_LEAD = 5;

export function formulaFragment(value: string, position: number) {
  const start =
    position >= value.length
      ? Math.max(0, value.length - FRAGMENT_LENGTH)
      : Math.max(0, position - FRAGMENT_LEAD);
  const end = Math.min(value.length, start + FRAGMENT_LENGTH);
  return `${start > 0 ? '…' : ''}${value.slice(start, end)}${end < value.length ? '…' : ''}`;
}

export function useFormatFormulaError() {
  const t = useTranslations('AdminFormula.errors');

  return useCallback(
    (error: FormulaError, value = '') => {
      const params = error.params ?? {};
      const suggestion = params.suggestion;
      switch (error.code) {
        case 'FORMULA_SYNTAX':
          switch (params.reason) {
            case 'TYPE_MISMATCH':
              return params.expected === 'number'
                ? t('typeMismatchNumber')
                : params.expected === 'boolean'
                  ? t('typeMismatchBoolean')
                  : t('typeMismatch');
            case 'ARGUMENT_COUNT':
              return params.max === undefined
                ? t('argumentCountMin', { min: params.min ?? 1 })
                : params.max === params.min
                  ? t('argumentCount', { min: params.min ?? 1 })
                  : t('argumentCountRange', {
                      min: params.min ?? 1,
                      max: params.max,
                    });
            case 'UNKNOWN_ENUM_VALUE':
              return t('unknownEnumValue', {
                value: String(params.value ?? ''),
                variable: String(params.variable ?? ''),
              });
            default:
              return error.position >= value.length
                ? t('syntaxEnd', {
                    fragment: formulaFragment(value, error.position),
                  })
                : t('syntax', {
                    fragment: formulaFragment(value, error.position),
                  });
          }
        case 'FORMULA_TOO_COMPLEX':
          return params.limit === 'LENGTH'
            ? t('tooLong', { max: params.max ?? 0 })
            : t('tooComplex');
        case 'UNKNOWN_VARIABLE':
          return suggestion === undefined
            ? t('unknownVariable', { name: String(params.name ?? '') })
            : t('unknownVariableSuggest', {
                name: String(params.name ?? ''),
                suggestion: String(suggestion),
              });
        case 'UNKNOWN_COEFFICIENT':
          return suggestion === undefined
            ? t('unknownCoefficient', { key: String(params.key ?? '') })
            : t('unknownCoefficientSuggest', {
                key: String(params.key ?? ''),
                suggestion: String(suggestion),
              });
        case 'VARIABLE_NOT_ALLOWED_AT_LEVEL':
          return t('variableNotAllowed', {
            variable: String(params.variable ?? ''),
          });
        case 'UNKNOWN_FUNCTION':
          return suggestion === undefined
            ? t('unknownFunction', { name: String(params.name ?? '') })
            : t('unknownFunctionSuggest', {
                name: String(params.name ?? ''),
                suggestion: String(suggestion),
              });
        case 'QUANTITY_NOT_ALLOWED':
          return t('quantityNotAllowed');
        default:
          return t('generic');
      }
    },
    [t],
  );
}
