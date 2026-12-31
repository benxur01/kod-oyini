import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const HINT = 'kod-oyini:kirgan';
const DRAFT = 'kod-oyini:muharrir:q:k';
const send = vi.fn<typeof fetch>();

/** Sessiya butun sahifaga bitta: har test uni yangidan boshlaydi. */
beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  send.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', send);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Where() {
  const { pathname, search, state } = useLocation();
  return <output>{JSON.stringify({ pathname, search, state: state as unknown })}</output>;
}
const where = () => JSON.parse(screen.getByRole('status').textContent) as { pathname: string; search: string; state: unknown };

async function show(path = '/', state: unknown = null) {
  const { Topbar } = await import('./Topbar');
  render(<MemoryRouter initialEntries={[{ pathname: path, state }]}><Topbar /><Where /></MemoryRouter>);
}
const nav = () => screen.getByRole('navigation', { name: 'Asosiy menyu' });
const marked = () => screen.getAllByRole('link').filter(link => link.hasAttribute('aria-current'))
  .map(link => `${link.textContent}: ${link.getAttribute('aria-current')}`);
const account = () => screen.getByRole('button', { name: /^Hisob:/ });
/** Hisob tugmasi, keyin "Chiqish" */
const leave = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(account());
  await user.click(screen.getByRole('menuitem', { name: 'Chiqish' }));
};

describe('menyu', () => {
  it('besh havola shu tartibda, kirmaganga Kirish va Ro\'yxatdan o\'tish', async () => {
    await show();
    expect(within(nav()).getAllByRole('link').map(link => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Kashf etish', '/kashf-etish'], ["O'rganish", '/organish'], ["O'ynash", '/oqituvchi'], ['Yaratish', '/oqituvchi/yangi'], ["Qo'shilish", '/'],
    ]);
    expect(screen.getByRole('link', { name: 'Kirish' }).getAttribute('href')).toBe('/oqituvchi/kirish');
    expect(screen.getByRole('link', { name: "Ro'yxatdan o'tish" }).getAttribute('href')).toBe('/oqituvchi/royxat');
    expect(screen.queryByRole('button', { name: /^Hisob:/ })).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ['/', "Qo'shilish: page"], ['/kashf-etish', 'Kashf etish: page'], ['/organish', "O'rganish: page"],
    ['/oqituvchi/kirish', 'Kirish: page'], ['/oqituvchi/royxat', "Ro'yxatdan o'tish: page"],
  ])('%s da faqat bitta band belgilangan', async (path, expected) => {
    await show(path);
    expect(marked()).toEqual([expected]);
  });

  it('kirish sahifalari orasida qaytish manzili saqlanadi, begona manzil olinmaydi', async () => {
    const user = userEvent.setup();
    await show('/oqituvchi/kirish', { from: '/oqituvchi/yangi', saved: true });
    await user.click(screen.getByRole('link', { name: "Ro'yxatdan o'tish" }));
    expect(where()).toMatchObject({ pathname: '/oqituvchi/royxat', state: { from: '/oqituvchi/yangi' } });
    cleanup();
    await show('/oqituvchi/kirish', { from: 'https://yomon.example' });
    await user.click(screen.getByRole('link', { name: "Ro'yxatdan o'tish" }));
    expect(where().state).toBeNull();
  });
});

describe("o'qituvchi sahifalari", () => {
  const shell = async (path: string) => {
    const { Shell } = await import('./Shell');
    render(<MemoryRouter initialEntries={[path]}><Shell><p>Sahifa</p></Shell><Where /></MemoryRouter>);
  };
  const search = () => screen.getByRole<HTMLInputElement>('searchbox', { name: "O'yin qidirish" });

  it.each([
    ['/kashf-etish', 'Kashf etish: page'], ['/oqituvchi', "O'yinlarim: page"], ['/oqituvchi/yangi', "O'yinlarim: true"], ['/oqituvchi/oyinlar/1', "O'yinlarim: true"],
    ['/oqituvchi/hisobotlar', 'Hisobotlar: page'], ['/oqituvchi/hisobot/1', 'Hisobotlar: true'],
  ])('%s da faqat bitta band belgilangan', async (path, expected) => {
    await shell(path);
    expect(within(nav()).getAllByRole('link').map(link => link.textContent)).toEqual(['Kashf etish', "O'yinlarim", 'Hisobotlar']);
    expect(marked()).toEqual([expected]);
  });

  it("qidiruv: ro'yxatda yozgan sari, boshqa sahifada Enter bilan", async () => {
    const user = userEvent.setup();
    await shell('/oqituvchi/hisobotlar');
    await user.type(search(), 'meros');
    await new Promise(done => { setTimeout(done, 400); });
    expect(where().pathname).toBe('/oqituvchi/hisobotlar');
    await user.keyboard('{Enter}');
    expect(where()).toMatchObject({ pathname: '/oqituvchi', search: '?q=meros' });
    expect(search().value).toBe('meros');
    await user.type(search(), ' 2');
    await vi.waitFor(() => expect(where().search).toBe('?q=meros+2'));
    expect(search().value).toBe('meros 2');
    await user.clear(search());
    await vi.waitFor(() => expect(where().search).toBe(''));
  });
});

describe('hisob', () => {
  it("belgi bo'lsa hisob tugmasi ko'rinadi, buning uchun so'rov yuborilmaydi", async () => {
    localStorage.setItem(HINT, '1');
    await show();
    expect(account().getAttribute('aria-label')).toBe("Hisob: O'qituvchi");
    expect(screen.queryByRole('link', { name: 'Kirish' })).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it('kirgan o\'qituvchining ismi chiqadi, brauzerda saqlanmaydi', async () => {
    send.mockResolvedValue(Response.json({ accessToken: 'maxfiy-token', expiresAt: '', teacher: { id: 't', email: 'e', name: 'Dilnoza Karimova' } }));
    const { session } = await import('../api/session');
    await session.login('e', 'p');
    await show('/oqituvchi');
    expect(screen.getByText('Dilnoza Karimova')).toBeTruthy();
    expect(screen.getByText('DK')).toBeTruthy();
    expect({ ...localStorage }).toEqual({ [HINT]: '1' });
  });

  it('chiqilgach belgi o\'chadi va Kirish qaytadi', async () => {
    const user = userEvent.setup();
    localStorage.setItem(HINT, '1');
    await show();
    await leave(user);
    expect(await screen.findByRole('link', { name: 'Kirish' })).toBeTruthy();
    expect(send.mock.calls.map(([path]) => path)).toEqual(['/api/auth/logout']);
    expect(localStorage).toHaveLength(0);
  });

  it("internet uzilsa hisobda qoladi, qoralama o'chmaydi", async () => {
    const user = userEvent.setup();
    localStorage.setItem(HINT, '1');
    localStorage.setItem(DRAFT, '{}');
    send.mockRejectedValue(new TypeError('uzildi'));
    await show();
    await leave(user);
    await user.click(screen.getByRole('button', { name: "O'chirib chiqish" }));
    await vi.waitFor(() => expect(account().querySelector('.spinner')).toBeNull());
    expect(send).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(DRAFT)).toBe('{}');
  });

  it("saqlanmagan savol bo'lsa avval so'raladi", async () => {
    const user = userEvent.setup();
    localStorage.setItem(HINT, '1');
    localStorage.setItem(DRAFT, '{}');
    await show('/oqituvchi');
    await leave(user);
    const dialog = screen.getByRole('dialog', { name: 'Saqlanmagan savollar bor' });
    expect(send).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Qolish' }));
    expect(localStorage.getItem(DRAFT)).toBe('{}');

    localStorage.removeItem(DRAFT);
    await leave(user);
    expect(await screen.findByRole('link', { name: 'Kirish' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
