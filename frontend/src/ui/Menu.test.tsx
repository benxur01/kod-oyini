import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Menu } from './Menu';
import { OnlineContext } from './surface';

afterEach(cleanup);

const edit = vi.fn<() => void>();
const remove = vi.fn<() => void>();
const show = (online = true) => render(
  <OnlineContext value={online}>
    <Menu label="Amallar: Meros" items={[
      { label: 'Tahrirlash', icon: 'pencil', onSelect: edit }, { label: 'Nusxalash', icon: 'copy', disabled: true, onSelect: vi.fn<() => void>() },
      { label: "O'chirish", icon: 'trash', network: true, onSelect: remove },
    ]} />
    <button type="button">Boshqa</button>
  </OnlineContext>,
);
const trigger = () => screen.getByRole('button', { name: 'Amallar: Meros' });
const focused = () => document.activeElement?.textContent;

describe('Menu', () => {
  it("klaviatura bilan: ochiladi, yuriladi, o'chirilgan band o'tkaziladi, Esc fokusni qaytaradi", async () => {
    const user = userEvent.setup();
    show();
    trigger().focus();
    await user.keyboard('{ArrowDown}');
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(focused()).toBe('Tahrirlash');
    await user.keyboard('{ArrowDown}');
    expect(focused()).toBe("O'chirish");
    await user.keyboard('{ArrowDown}');
    expect(focused()).toBe('Tahrirlash');
    await user.keyboard('{End}{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('band tanlansa yopiladi va fokus tugmada qoladi', async () => {
    const user = userEvent.setup();
    show();
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: "O'chirish" }));
    expect(remove).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it("tashqariga bosilsa yopiladi, internetsiz tarmoq amallari o'chadi", async () => {
    const user = userEvent.setup();
    show(false);
    await user.click(trigger());
    expect(screen.getByRole<HTMLButtonElement>('menuitem', { name: "O'chirish" }).disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Boshqa' }));
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
