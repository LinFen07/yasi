import { request, isAuthError } from './request';
import { getToken, setToken } from './token';
import router from '../router';
import { message } from 'antd';

jest.mock('axios', () => ({ create: () => ({
  interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } }
}) }));
jest.mock('../router', () => ({ navigate: jest.fn().mockResolvedValue(undefined) }));
jest.mock('antd', () => ({ message: { warning: jest.fn() } }));
const [onResponse] = request.interceptors.response.use.mock.calls[0];

test.each([400, 401, '400', '401'])('redirects expired session for business code %s', async code => {
  setToken('expired-token');
  await expect(Promise.resolve().then(() => onResponse({ data: { code, message: '登录失效' } }))).rejects.toMatchObject({ isAuthError: true });
  expect(getToken()).toBeNull();
  expect(router.navigate).toHaveBeenCalledWith('/login');
});

test('permission failure explains that a teacher account is required', async () => {
  const error = await onResponse({ data: { code: 502, message: '用户没有权限访问' } }).catch(error => error);
  expect(isAuthError(error)).toBe(true);
  expect(message.warning).toHaveBeenLastCalledWith(expect.stringContaining('教师账号'));
});
