import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import Evaluation from './index';
import tasks from '../../store/tasks';
import { request } from '../../utils';
jest.mock('axios', () => ({}));

jest.mock('../../utils', () => ({
  request: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
  getToken: () => 'test-token',
  isAuthError: () => false
}));
jest.mock('../../utils/request', () => ({ request: require('../../utils').request }));

const essay = {
  id: 457, studentId: 293, questionId: 577, paperId: 33,
  composition: 'First line\nSecond line <img src=x onerror=alert(1)>',
  review: '原评语', score: 0, realName: '张三', userName: '202621754302',
  paperTitle: '模考2', createTime: '2026-11-28 16:30:46'
};
let saved;
let statsFail;
let rows;

beforeAll(() => {
  window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  window.scrollTo = jest.fn();
  document.execCommand = jest.fn();
});

beforeEach(() => {
  jest.clearAllMocks();
  saved = false;
  statsFail = false;
  rows = [essay];
  request.post.mockResolvedValue({ data: { code: 1, response: { total: 0, list: [] } } });
  request.get.mockImplementation(async (url, { params }) => {
    if (url.endsWith('judgeStats')) {
      if (statsFail) throw new Error('统计暂不可用');
      return { data: { code: 1, response: { total: 276, pending: saved ? 274 : 275, graded: saved ? 2 : 1 } } };
    }
    const items = saved ? rows.map(row => ({ ...row, score: 6, review: '修改后的评语' })) : rows;
    return { data: { code: 1, response: { items, counts: 276, pageNo: params.pageNow, pageSize: 10 } } };
  });
  request.put.mockImplementation(async () => {
    saved = true;
    return { data: { code: 1, response: true } };
  });
});

function renderPage() {
  const store = configureStore({ reducer: { tasks, user: () => ({ userInfo: { id: 7 } }) } });
  return render(<Provider store={store}><Evaluation /></Provider>);
}

test('shows essays even when the separate paper-name lookup is empty', async () => {
  renderPage();
  expect(await screen.findByText('张三')).toBeInTheDocument();
  expect(screen.getByText('202621754302')).toBeInTheDocument();
  expect(screen.getByText('Task 2')).toBeInTheDocument();
  expect(screen.getByText('总作文').textContent).toContain('276');
  fireEvent.click(screen.getByTitle('2'));
  await waitFor(() => expect(request.get).toHaveBeenCalledWith('/api/teacher/exam/paper/allIdAndJudge', {
    params: { userId: 7, pageNow: 2, pageSize: 10 }
  }));
  fireEvent.change(screen.getByPlaceholderText('考生姓名'), { target: { value: ' 张三 ' } });
  fireEvent.click(screen.getByRole('button', { name: /筛选/ }));
  await waitFor(() => expect(request.get).toHaveBeenCalledWith('/api/teacher/exam/paper/allIdAndJudge', {
    params: { userId: 7, pageNow: 1, pageSize: 10, studentName: '张三' }
  }));
});

test('a statistics error does not hide a successful essay list', async () => {
  statsFail = true;
  renderPage();
  expect(await screen.findByText('张三')).toBeInTheDocument();
  expect(screen.getByText('统计暂不可用')).toBeInTheDocument();
});

test('restores zero score and review, displays literal essay text, and refreshes after saving', async () => {
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: '修改' }));
  expect(screen.getByLabelText('评分（0–9）')).toHaveValue('0');
  expect(screen.getByLabelText('评语')).toHaveValue('原评语');
  expect(screen.getByText(/First line/).textContent).toBe(essay.composition);
  expect(within(screen.getByText(/First line/)).queryByRole('img')).toBeNull();
  expect(screen.getByText(/Governments should spend money on railways/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('评分（0–9）'), { target: { value: '6' } });
  fireEvent.change(screen.getByLabelText('评语'), { target: { value: ' 修改后的评语 ' } });
  fireEvent.click(screen.getByRole('button', { name: '保存修改' }));
  await screen.findByRole('button', { name: '修改' });
  expect(await screen.findByText('修改后的评语')).toBeInTheDocument();
  expect(request.put).toHaveBeenCalledWith('/api/teacher/exam/paper/judgement', null, {
    params: { id: 457, score: 6, review: '修改后的评语' }
  });
  await waitFor(() => expect(screen.getByText('待评阅', { selector: '.evaluation-page__stat' })).toHaveTextContent('274'));
  fireEvent.click(screen.getByRole('button', { name: '修改' }));
  expect(screen.getByLabelText('评分（0–9）')).toHaveValue('6');
  expect(screen.getByLabelText('评语')).toHaveValue('修改后的评语');
});

test('a rejected save preserves the draft and leaves the list unchanged', async () => {
  rows = [{ ...essay, score: null, review: null }];
  request.put.mockResolvedValue({ data: { code: 500, message: '批改失败' } });
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: '评阅' }));
  fireEvent.change(screen.getByLabelText('评分（0–9）'), { target: { value: '6' } });
  fireEvent.change(screen.getByLabelText('评语'), { target: { value: '草稿评语' } });
  fireEvent.click(screen.getByRole('button', { name: '提交评价' }));
  await screen.findByText(/提交失败.*批改失败/);
  expect(screen.getByLabelText('评语')).toHaveValue('草稿评语');
  fireEvent.click(screen.getByRole('button', { name: /返回列表/ }));
  expect(screen.getByRole('button', { name: '评阅' })).toBeInTheDocument();
  expect(screen.queryByText('草稿评语')).not.toBeInTheDocument();
});

test('cannot submit an empty review in edit mode', async () => {
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: '修改' }));
  fireEvent.change(screen.getByLabelText('评语'), { target: { value: ' \n ' } });
  fireEvent.click(screen.getByRole('button', { name: '保存修改' }));
  await screen.findByText(/评语不能为空/);
  expect(request.put).not.toHaveBeenCalled();
});
