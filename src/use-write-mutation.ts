import { useMutation, type UseMutationOptions } from '@tanstack/react-query';
import { createContext, useContext, useId } from 'react';
import { requestError } from './api-ui';

export const ToastContext = createContext<(source: string, message: string, failed?: boolean) => void>(() => {});

export function useWriteMutation<Result, Input = void>({
  successMessage, onSuccess, ...options
}: Pick<UseMutationOptions<Result, Error, Input>, 'mutationFn' | 'onSuccess'> & {
  successMessage: string | ((input: Input, result: Result) => string);
}) {
  const source = useId();
  const notify = useContext(ToastContext);
  return useMutation<Result, Error, Input>({
    ...options,
    onError: (error) => notify(source, requestError(error), true),
    onSuccess: (...args) => {
      notify(source, typeof successMessage === 'string' ? successMessage : successMessage(args[1], args[0]));
      return onSuccess?.(...args);
    },
  });
}
