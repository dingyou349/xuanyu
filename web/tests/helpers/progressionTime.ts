import {fireEvent, screen} from '@testing-library/react';

/** Enter a complete civil time through the same quick editor available to users. */
export function setProgressionTime(title: string, date: string, time = '12:00:00') {
  fireEvent.doubleClick(screen.getByRole('button', {name: `${title}目标时间`}));
  fireEvent.change(screen.getByLabelText(`${title}目标快捷时间`), {
    target: {value: `${date.replaceAll('-', '')}${time.replaceAll(':', '')}`},
  });
}
