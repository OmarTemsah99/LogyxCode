/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { LogyMascot } from './LogyMascot';

describe('LogyMascot', () => {
  it('renders the LogyxCodeLogo neural brain mascot in idle mood with neural spheres', () => {
    render(<LogyMascot />);
    const mascot = screen.getByTestId('logy-mascot');
    expect(mascot.getAttribute('data-mood')).toBe('idle');
    expect(screen.getByTestId('logy-neural-spheres')).toBeTruthy();
  });

  it('renders dual spinning loading rings and neural spheres in loading and thinking moods', () => {
    const { rerender } = render(<LogyMascot mood="loading" />);
    expect(screen.getByTestId('logy-mascot').getAttribute('data-mood')).toBe(
      'loading',
    );
    expect(screen.getByTestId('logy-eye-spinner-left')).toBeTruthy();
    expect(screen.getByTestId('logy-eye-spinner-right')).toBeTruthy();

    rerender(<LogyMascot mood="thinking" />);
    expect(screen.getByTestId('logy-mascot').getAttribute('data-mood')).toBe(
      'thinking',
    );
    expect(screen.getByTestId('logy-eye-spinner-left')).toBeTruthy();
    expect(screen.getByTestId('logy-eye-spinner-right')).toBeTruthy();
  });

  it('switches to password-hidden and password-peek moods for auth forms', () => {
    const { rerender } = render(<LogyMascot mood="password-hidden" />);
    expect(screen.getByTestId('logy-mascot').getAttribute('data-mood')).toBe(
      'password-hidden',
    );
    expect(screen.getByTestId('logy-hands-covering')).toBeTruthy();

    rerender(<LogyMascot mood="password-peek" />);
    expect(screen.getByTestId('logy-mascot').getAttribute('data-mood')).toBe(
      'password-peek',
    );
    expect(screen.getByTestId('logy-hands-peeking')).toBeTruthy();
  });

  it('escalates from happy -> dizzy -> overclock when poked rapidly', () => {
    const onPoke = jest.fn();
    render(<LogyMascot onPoke={onPoke} />);
    const mascot = screen.getByTestId('logy-mascot');

    // 1st poke -> happy + quip bubble
    fireEvent.click(mascot);
    expect(mascot.getAttribute('data-mood')).toBe('happy');
    expect(screen.getByTestId('logy-mascot-speech')).toBeTruthy();

    // 2nd & 3rd pokes -> dizzy
    fireEvent.click(mascot);
    fireEvent.click(mascot);
    expect(mascot.getAttribute('data-mood')).toBe('dizzy');

    // 4th & 5th pokes -> overclock
    fireEvent.click(mascot);
    fireEvent.click(mascot);
    expect(mascot.getAttribute('data-mood')).toBe('overclock');
    expect(onPoke).toHaveBeenCalledTimes(5);
  });
});
