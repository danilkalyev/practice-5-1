import { Book } from './task1-types';

// Укажите URL своего ресурса books в файле .env (см. .env.example).
const API_URL = import.meta.env.VITE_API_URL?.replace(/\/$/, '');

interface BookDTO {
  id: string;
  title: string;
  author: string;
  year?: number;
  rating?: number;
}

function resourceUrl(): string {
  if (!API_URL) throw new Error('Укажите VITE_API_URL в файле .env и перезапустите сервер.');
  return API_URL;
}

function mapFromServer(dto: BookDTO): Book {
  return { id: dto.id, title: dto.title, authors: [dto.author], year: dto.year, rating: dto.rating };
}

export function parseBookList(raw: unknown): Book[] {
  if (!Array.isArray(raw)) throw new Error('books: ожидается массив');
  return raw.map((item: unknown, index: number) => {
    const path = `books[${index}]`;
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`${path}: ожидается объект`);
    }
    const record = item as Record<string, unknown>;
    for (const field of ['id', 'title', 'author']) {
      if (typeof record[field] !== 'string') throw new Error(`${path}.${field}: ожидается строка`);
    }
    for (const field of ['year', 'rating']) {
      if (record[field] !== undefined && (typeof record[field] !== 'number' || !Number.isFinite(record[field]))) {
        throw new Error(`${path}.${field}: ожидается число`);
      }
    }
    return mapFromServer(record as unknown as BookDTO);
  });
}

function mapToServer(book: Book): Omit<BookDTO, 'id'> {
  return { title: book.title, author: book.authors[0] ?? '', year: book.year, rating: book.rating };
}

export async function fetchBooks(): Promise<Book[]> {
  const response = await fetch(resourceUrl());
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const raw: unknown = await response.json();
  return parseBookList(raw);
}

export async function saveBook(book: Book): Promise<Book> {
  const response = await fetch(resourceUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(mapToServer(book)),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const dto: BookDTO = await response.json();
  return mapFromServer(dto);
}

export async function deleteBook(id: string): Promise<void> {
  const response = await fetch(`${resourceUrl()}/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}
