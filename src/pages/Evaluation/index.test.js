import React from 'react';
import { configure, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import Evaluation from './index';
import tasks from '../../store/tasks';
import { request } from '../../utils';
import { validateWritingGrade } from '../../utils/writing';

jest.setTimeout(60000);
configure({ asyncUtilTimeout: 5000 });

jest.mock('axios', () => ({}));
jest.mock('../../utils', () => ({ request: { get: jest.fn(), put: jest.fn() }, getToken: () => 'token', isAuthError: () => false }));
jest.mock('../../utils/request', () => ({ request: require('../../utils').request }));

const essays = [
  { id: 1, questionId: 359, partNo: 1, userName: null, composition: '第一篇正文', score: null, review: null },
  { id: 2, questionId: 577, partNo: 2, composition: '第二篇正文', score: 0, review: '原评语' }
];
let rows;
beforeAll(() => {
  window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  window.scrollTo = jest.fn();
});
beforeEach(() => {
  jest.clearAllMocks();
  rows = [{ studentId: 3, paperId: 4, realName: '张三', userName: '123', paperTitle: '模拟试卷', graded: false, essays }];
  request.get.mockImplementation(async url => url.endsWith('judgeStats')
    ? { data: { code: 1, response: { total: 2, pending: 1, graded: 1 } } }
    : { data: { code: 1, response: { items: rows, counts: 1 } } });
  request.put.mockResolvedValue({ data: { code: 1, response: true } });
});
const renderPage = () => render(<Provider store={configureStore({ reducer: { tasks, user: () => ({ userInfo: { id: 7 } }) } })}><Evaluation /></Provider>);

test('one paper contains two essays and preserves drafts across switching and submission', async () => {
  renderPage();
  expect(await screen.findByText('张三')).toBeInTheDocument();
  expect(screen.queryByRole('columnheader', { name: '题目' })).not.toBeInTheDocument();
  expect(screen.queryByRole('columnheader', { name: '评价' })).not.toBeInTheDocument();
  expect(screen.getByRole('columnheader', { name: '作文1' })).toBeInTheDocument();
  expect(screen.getByRole('columnheader', { name: '作文2' })).toBeInTheDocument();
  const cells = within(screen.getByRole('row', { name: /张三/ })).getAllByRole('cell');
  expect(cells[6]).toHaveTextContent('-');
  expect(cells[7]).toHaveTextContent('0');
  fireEvent.click(screen.getByRole('button', { name: '评阅' }));
  expect(screen.getByText('第一篇正文')).toBeVisible();
  expect(screen.getAllByText('123')[0]).toBeVisible();
  fireEvent.change(screen.getByRole('spinbutton', { name: '评分（0–9）' }), { target: { value: '6' } });
  fireEvent.change(screen.getByRole('textbox', { name: '评语' }), { target: { value: '第一篇评语' } });
  fireEvent.click(screen.getByRole('tab', { name: /作文2/ }));
  expect(screen.getByText('第二篇正文')).toBeVisible();
  expect(screen.getByRole('spinbutton', { name: '评分（0–9）' })).toHaveValue('0');
  fireEvent.change(screen.getByRole('textbox', { name: '评语' }), { target: { value: '第二篇评语' } });
  fireEvent.click(screen.getByRole('tab', { name: /作文1/ }));
  expect(screen.getByRole('textbox', { name: '评语' })).toHaveValue('第一篇评语');
  fireEvent.click(screen.getByRole('button', { name: '提交评阅' }));
  await waitFor(() => expect(request.put).toHaveBeenCalledWith('/api/teacher/exam/paper/writing-papers/grades', {
    studentId: 3, paperId: 4, grades: [{ id: 1, score: 6, review: '第一篇评语' }, { id: 2, score: 0, review: '第二篇评语' }]
  }));
});

test('one submitted essay is shown with its actual part number', async () => {
  rows = [{ ...rows[0], essays: [essays[1]] }];
  renderPage();
  await screen.findByText('张三');
  const cells = within(screen.getByRole('row', { name: /张三/ })).getAllByRole('cell');
  expect(cells[6]).toHaveTextContent('-');
  expect(cells[7]).toHaveTextContent('0');
  fireEvent.click(screen.getByRole('button', { name: '评阅' }));
  expect(screen.getByText('目前只收到一篇作文')).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: /作文2/ })).toBeInTheDocument();
});

test('scores follow the essay part even if the array order changes', async () => {
  rows = [{ ...rows[0], essays: [essays[1], { ...essays[0], score: 7 }] }];
  renderPage();
  await screen.findByText('张三');
  const cells = within(screen.getByRole('row', { name: /张三/ })).getAllByRole('cell');
  expect(cells[6]).toHaveTextContent('7');
  expect(cells[7]).toHaveTextContent('0');
});

test('failed batch submission keeps both drafts', async () => {
  request.put.mockResolvedValue({ data: { code: 500, message: '保存失败' } });
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: '评阅' }));
  fireEvent.change(screen.getByRole('spinbutton', { name: '评分（0–9）' }), { target: { value: '6' } });
  fireEvent.change(screen.getByRole('textbox', { name: '评语' }), { target: { value: '草稿' } });
  fireEvent.click(screen.getByRole('button', { name: '提交评阅' }));
  await screen.findByText(/提交失败.*保存失败/);
  expect(screen.getByRole('textbox', { name: '评语' })).toHaveValue('草稿');
});

test('validation switches to the incomplete essay and does not submit', async () => {
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: '评阅' }));
  fireEvent.click(screen.getByRole('tab', { name: /作文2/ }));
  fireEvent.click(screen.getByRole('button', { name: '提交评阅' }));
  await waitFor(() => expect(screen.getByRole('tab', { name: /作文1/ })).toHaveAttribute('aria-selected', 'true'));
  expect(request.put).not.toHaveBeenCalled();
});

test('review length matches the database limit', () => {
  expect(() => validateWritingGrade(6, '评'.repeat(500))).not.toThrow();
  expect(() => validateWritingGrade(6, '评'.repeat(501))).toThrow(/500/);
});
