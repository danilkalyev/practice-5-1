import './styles.css';
import { Book } from './task1-types';
import { initApp, type AsyncState, type BookSource } from './loading';
import { applyFilters, filterByAuthor, filterByMinYear } from './task3-filters';
import { createBookFromForm } from "./task4-integration";
import { filterByTitle, sortBooks } from './task5-utils';
import { BookCatalog } from './task6-classes';
import { Wishlist } from './task7-wishlist';
import { fetchBooks, saveBook, deleteBook } from './api';

// ============================================================
// СОСТОЯНИЕ
// ============================================================
let state: AsyncState<Book[]> = { status: 'loading' };

// Временное сообщение об ошибке сохранения (список при этом не пропадает)
let errorMessage = '';

let wishlist = new Wishlist();

const savedWishlist = localStorage.getItem('wishlist');
if (savedWishlist) {
  wishlist = new Wishlist(JSON.parse(savedWishlist));
}

function saveWishlist() {
  localStorage.setItem('wishlist', JSON.stringify(wishlist.getFavoriteIds()));
}

// ============================================================
// DOM-элементы
// ============================================================
const bookList = document.querySelector('#bookList') as HTMLDivElement;
const wishlistContainer = document.querySelector('#wishlistContainer') as HTMLDivElement;
const form = document.querySelector('#bookForm') as HTMLFormElement;
const filterBtn = document.querySelector('#applyFilters') as HTMLButtonElement;
const authorInput = document.querySelector('#filterAuthor') as HTMLInputElement;
const yearInput = document.querySelector('#filterYear') as HTMLInputElement;
const errorBox = document.querySelector('#errorMessage') as HTMLDivElement;
const searchInput = document.querySelector('#searchInput') as HTMLInputElement;
const sortBySelect = document.querySelector('#sortBy') as HTMLSelectElement;

// ============================================================
// СОХРАНЕНИЕ (асинхронно, с обработкой ошибок)
// ============================================================
let errorTimer: ReturnType<typeof setTimeout> | undefined;
function showTemporaryError(error: unknown) {
  errorMessage = error instanceof Error ? error.message : 'Неизвестная ошибка';
  clearTimeout(errorTimer);
  render();
  errorTimer = setTimeout(() => { errorMessage = ''; render(); }, 3000);
}

// ============================================================
// СОЗДАНИЕ КАРТОЧКИ
// ============================================================
function createBookCard(book: Book): HTMLDivElement {
  const card = document.createElement('div');
  card.className = 'book-card';

  const titleEl = document.createElement('h3');
  titleEl.textContent = `${book.title} — ${book.authors.join(', ')}${book.year ? `, ${book.year}` : ''}`;
  card.append(titleEl);

  if (book.rating !== undefined) {
    const ratingEl = document.createElement('p');
    ratingEl.textContent = `Рейтинг: ${book.rating}`;
    card.append(ratingEl);
  }

  // Кнопка «Удалить»
  const deleteBtn = document.createElement('button');
  deleteBtn.textContent = 'Удалить';
  deleteBtn.addEventListener('click', async () => {
    if (state.status !== 'success') return;
    deleteBtn.disabled = true;
    try {
      await deleteBook(book.id);
      if (state.status === 'success') {
        state = { status: 'success', data: state.data.filter(b => b.id !== book.id) };
        render();
      }
    } catch (error) {
      deleteBtn.disabled = false;
      showTemporaryError(error);
    }
  });
  card.append(deleteBtn);

  // Кнопка «Избранное»
  const favBtn = document.createElement('button');
  favBtn.textContent = wishlist.has(book.id) ? '❤️ В избранном' : '🤍 В избранное';
  favBtn.addEventListener('click', () => {
    wishlist.toggle(book.id);
    saveWishlist();
    render();
  });
  card.append(favBtn);

  return card;
}

// ============================================================
// ОТРИСОВКА
// ============================================================
function renderBooks(books: Book[]) {
  bookList.innerHTML = '';

  if (books.length === 0) {
    bookList.textContent = 'Книги не найдены. Попробуйте изменить фильтры.';
    return;
  }

  books.forEach(book => {
    bookList.append(createBookCard(book));
  });
}

function renderWishlist(catalog: BookCatalog) {
  wishlistContainer.innerHTML = '';
  const favBooks = wishlist.getFavorites(catalog);

  if (favBooks.length === 0) {
    wishlistContainer.textContent = 'Пока ничего не добавлено';
    return;
  }

  favBooks.forEach(book => {
    wishlistContainer.append(createBookCard(book));
  });
}

// Отрисовка списка книг с учётом фильтров и сортировки
function renderSuccess(books: Book[]) {
  const catalog = new BookCatalog('main', books);

  const filters: ((book: Book) => boolean)[] = [];
  if (authorInput.value.trim()) filters.push(filterByAuthor(authorInput.value.trim()));
  if (yearInput.value) filters.push(filterByMinYear(parseInt(yearInput.value, 10)));
  if (searchInput.value.trim()) filters.push(filterByTitle(searchInput.value.trim()));

  const filtered = applyFilters(catalog.getBooks(), filters);
  const sorted = sortBooks(filtered, sortBySelect.value as 'year' | 'rating');

  renderBooks(sorted);
  renderWishlist(catalog);
}

function renderError(message: string) {
  bookList.innerHTML = '';
  wishlistContainer.innerHTML = '';

  const box = document.createElement('div');
  box.style.color = 'white';
  box.style.background = '#d33';
  box.style.padding = '16px';
  box.style.borderRadius = '8px';
  box.textContent = message;

  const retryBtn = document.createElement('button');
  retryBtn.textContent = 'Повторить попытку';
  retryBtn.style.marginLeft = '12px';
  retryBtn.addEventListener('click', () => {
    void reload();
  });
  box.append(retryBtn);

  bookList.append(box);
}

// Единая функция отрисовки — вызывается после каждого изменения state
function render() {
  errorBox.textContent = errorMessage;
  errorBox.style.color = 'red';

  switch (state.status) {
    case 'idle':
      bookList.textContent = 'Нажмите, чтобы загрузить данные';
      wishlistContainer.innerHTML = '';
      break;
    case 'loading':
      bookList.textContent = 'Загрузка данных...';
      wishlistContainer.innerHTML = '';
      break;
    case 'success':
      renderSuccess(state.data);
      break;
    case 'error':
      renderError(state.message);
      break;
  }
}

// ============================================================
// ИНИЦИАЛИЗАЦИЯ
// ============================================================
function publish(next: AsyncState<Book[]>) {
  state = next;
  render();
}

// Источник можно заменить, не меняя сценарий загрузки или отрисовку.
const memorySource: BookSource = {
  async load() {
    return [{ id: 'local-1', title: 'Солярис', authors: ['Станислав Лем'] }];
  },
};
const httpSource: BookSource = { load: fetchBooks };
// Для проверки без сети замените httpSource на memorySource.
const source: BookSource = httpSource;
void memorySource;
const reload = () => initApp(source, publish);
void reload();

// ============================================================
// ОБРАБОТЧИК ФОРМЫ
// ============================================================
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (state.status !== 'success') return;

  let newBook: Book;
  try {
    newBook = createBookFromForm(new FormData(form));
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : 'Ошибка в форме';
    render();
    return;
  }

  errorMessage = '';
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (submit) submit.disabled = true;
  try {
    const savedBook = await saveBook(newBook);
    if (state.status === 'success') {
      state = { status: 'success', data: [...state.data, savedBook] };
      form.reset();
      render();
    }
  } catch (error) {
    showTemporaryError(error);
  } finally {
    if (submit) submit.disabled = false;
  }
});

// ============================================================
// ФИЛЬТРЫ И СОРТИРОВКА
// ============================================================
filterBtn.addEventListener('click', render);
searchInput.addEventListener('input', render);
sortBySelect.addEventListener('change', render);
