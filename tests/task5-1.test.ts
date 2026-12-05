import { describe, expect, it } from 'vitest';
import { parseBookList } from '../src/api';
import { initApp, type AsyncState, type BookSource } from '../src/loading';
import type { Book } from '../src/task1-types';

const dto = { id: 'b-101', title: 'Солярис', author: 'Станислав Лем', year: 1961, rating: 5 };
const book: Book = { id: dto.id, title: dto.title, authors: [dto.author], year: dto.year, rating: dto.rating };

describe('Проверка данных сервера', () => {
  it('преобразует серверный формат в книгу', () => {
    expect(parseBookList([dto])).toEqual([book]);
  });
  it('указывает путь к повреждённому автору', () => {
    expect(() => parseBookList([dto, { ...dto, id: 'b-102', author: null }])).toThrow('books[1].author');
  });
  it('проверяет корень и необязательные числовые поля', () => {
    expect(() => parseBookList({})).toThrow('books');
    expect(() => parseBookList([{ ...dto, year: null }])).toThrow('books[0].year');
    expect(parseBookList([{ id: '1', title: 'Книга', author: 'Автор' }])[0].authors).toEqual(['Автор']);
  });
});

describe('Сценарий загрузки', () => {
  it('публикует загрузку и успешный результат', async () => {
    const states: AsyncState<Book[]>[] = [];
    const source: BookSource = { load: async () => [book] };
    await initApp(source, state => states.push(state));
    expect(states).toEqual([{ status: 'loading' }, { status: 'success', data: [book] }]);
  });
  it('считает пустой каталог успешным результатом', async () => {
    const states: AsyncState<Book[]>[] = [];
    await initApp({ load: async () => parseBookList([]) }, state => states.push(state));
    expect(states).toEqual([{ status: 'loading' }, { status: 'success', data: [] }]);
  });
  it('публикует ошибку при отказе источника', async () => {
    const states: AsyncState<Book[]>[] = [];
    await initApp({ load: async () => { throw new Error('Источник недоступен'); } }, state => states.push(state));
    expect(states).toEqual([{ status: 'loading' }, { status: 'error', message: 'Источник недоступен' }]);
  });
  it('при повторной попытке использует тот же источник', async () => {
    let attempts = 0;
    const source: BookSource = { load: async () => { if (++attempts === 1) throw new Error('Первая попытка не удалась'); return [book]; } };
    const states: AsyncState<Book[]>[] = [];
    await initApp(source, state => states.push(state));
    await initApp(source, state => states.push(state));
    expect(states).toEqual([{ status: 'loading' }, { status: 'error', message: 'Первая попытка не удалась' }, { status: 'loading' }, { status: 'success', data: [book] }]);
  });
});
