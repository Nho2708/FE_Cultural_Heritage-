import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { cardOf, detailOf, HUE, publicApi } from '../test/discoveryFixtures';
import { envelope, mockApi, studentOf, studentServer } from '../test/fixtures';
import { renderApp, signInAs } from '../test/renderApp';

// Trang chủ khám phá: công khai, dữ liệu từ /public/home, không có ô nhập mã bài học.

const withDetail = () => (call: { path: string }) =>
  call.path.split('?')[0] === `/public/heritages/${HUE.slug}` ? envelope(200, { data: detailOf() }) : undefined;

describe('Trang chủ', () => {
  it('khách thấy ảnh lớn đầu trang, di sản nổi bật, khám phá theo vùng và loại; không có ô nhập mã bài học', async () => {
    const calls = mockApi(withDetail(), publicApi());
    renderApp('/');

    expect(await screen.findByRole('heading', { level: 1, name: 'Khám phá di sản Việt Nam' })).toBeInTheDocument();
    expect(await screen.findByText(/Tìm hiểu 20 di sản văn hóa và thiên nhiên/)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: 'Di sản nổi bật' })).toBeInTheDocument();

    const featured = screen.getByRole('link', { name: /Dân ca Quan họ Bắc Ninh/ });
    expect(featured).toHaveAttribute('href', '/di-san/dan-ca-quan-ho-bac-ninh');
    expect(screen.getByRole('link', { name: /Xem tất cả 20 di sản/ })).toHaveAttribute('href', '/di-san');

    // Vùng và loại dẫn tới danh sách đã lọc sẵn, kèm số di sản.
    expect(screen.getByRole('link', { name: /11 DI SẢNs*Miền Bắc/ })).toHaveAttribute('href', `/di-san?vung=${encodeURIComponent('Bắc')}`);
    expect(screen.getByRole('link', { name: /6 DI SẢNs*Phi vật thể/ })).toHaveAttribute('href', '/di-san?loai=INTANGIBLE');

    expect(screen.getAllByRole('link', { name: /Đăng nhập/ }).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText(/mã bài học/i)).not.toBeInTheDocument();
    expect(calls.every((call) => call.authorization === undefined)).toBe(true);
  });

  it('chân trang có liên kết khám phá, lời ghi nguồn nội dung và ghi công ảnh; không có liên kết Android khi chưa có tệp', async () => {
    mockApi(withDetail(), publicApi());
    renderApp('/');

    const footer = await screen.findByRole('contentinfo');
    expect(within(footer).getByRole('link', { name: 'Bản đồ di sản' })).toHaveAttribute('href', '/ban-do');
    expect(within(footer).getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute('href', '/dang-nhap');
    expect(within(footer).getByText(/Nội dung di sản tham khảo từ Cục Di sản văn hóa \(dsvh\.gov\.vn\)\. Ảnh từ Wikimedia Commons, ghi công theo từng ảnh\./)).toBeInTheDocument();
    expect(within(footer).queryByRole('link', { name: 'Tải app cho Android' })).not.toBeInTheDocument();
  });

  it('ảnh đầu trang có dòng ghi công của ảnh', async () => {
    mockApi(withDetail(), publicApi());
    renderApp('/');
    expect(await screen.findByText(/Ảnh: Vyacheslav Argenberg · CC BY 4\.0 · Wikimedia Commons/)).toBeInTheDocument();
  });

  it('ảnh Wikimedia Commons hiện bằng bản thu nhỏ', async () => {
    mockApi(withDetail(), publicApi());
    renderApp('/');
    await screen.findByRole('heading', { level: 2, name: 'Di sản nổi bật' });
    // Chỉ ảnh di sản trong nội dung trang; biểu trưng ở thanh trên là ảnh của ứng dụng, không phải ảnh Wikimedia Commons.
    const sources = [...document.querySelectorAll('img:not(header img)')].map((img) => img.getAttribute('src'));
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.every((src) => src?.includes('/commons/thumb/'))).toBe(true);
  });

  it('tìm kiếm ở trang chủ chuyển sang trang tìm kiếm với từ khóa', async () => {
    mockApi(withDetail(), publicApi());
    const user = userEvent.setup();
    const { router } = renderApp('/');

    await user.type(await screen.findByRole('searchbox', { name: 'Từ khóa' }), 'thang long');
    await user.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/di-san'));
    expect(router.state.location.search).toBe('?tu-khoa=thang+long');
  });

  it('gợi ý nhanh dẫn tới tìm kiếm theo từ khóa hoặc theo loại', async () => {
    mockApi(withDetail(), publicApi());
    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('link', { name: 'Vịnh Hạ Long' })).toHaveAttribute('href', `/di-san?tu-khoa=${encodeURIComponent('Vịnh Hạ Long').replace(/%20/g, '+')}`);
    expect(screen.getByRole('link', { name: 'Phi vật thể' })).toHaveAttribute('href', '/di-san?loai=INTANGIBLE');
  });

  it('từ khóa một ký tự báo lỗi ngay dưới ô và không chuyển trang', async () => {
    mockApi(withDetail(), publicApi());
    const user = userEvent.setup();
    const { router } = renderApp('/');

    await user.type(await screen.findByRole('searchbox', { name: 'Từ khóa' }), 'a');
    await user.click(screen.getByRole('button', { name: 'Tìm kiếm' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Từ khóa không hợp lệ: phải dài 2-100 ký tự.');
    expect(router.state.location.pathname).toBe('/');
  });

  it('học sinh đã đăng nhập thấy nút vào trang học; trang này vẫn dùng bộ giao diện mặc định', async () => {
    signInAs(studentOf(5));
    mockApi(studentServer(studentOf(5)), withDetail(), publicApi());
    renderApp('/');

    const enter = await screen.findByRole('link', { name: 'Vào trang học của em' });
    expect(enter).toHaveAttribute('href', '/hoc');
    expect(screen.queryByRole('link', { name: 'Đăng nhập' })).not.toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('data-bo-giao-dien', 'mac-dinh');
  });

  it('chưa có tệp cài đặt Android thì ghi rõ thay vì hiện nút không dẫn đi đâu', async () => {
    mockApi(withDetail(), publicApi());
    renderApp('/');
    expect(await screen.findByText('Tệp cài đặt cho Android sẽ có ở đây khi app hoàn thành.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Tải tệp cài đặt cho Android/ })).not.toBeInTheDocument();
  });

  it('ảnh đầu trang có lối "Xem giới thiệu" sang trang Giới thiệu; khối app nói đủ hai chế độ Khách tham quan và Học sinh', async () => {
    mockApi(withDetail(), publicApi());
    renderApp('/');

    expect(await screen.findByRole('link', { name: 'Xem giới thiệu' })).toHaveAttribute('href', '/gioi-thieu');
    expect(document.querySelector('video')).toBeNull();
    const app = screen.getByRole('region', { name: 'Một app, hai chế độ: tham quan và học tập' });
    expect(within(app).getByText('Khách tham quan')).toBeInTheDocument();
    expect(within(app).getByText(/Bản đồ di sản và "Gần bạn", dòng thời gian, mô hình 3D, nghe thuyết minh bằng 5 ngôn ngữ/)).toBeInTheDocument();
    expect(within(app).getByText('Học sinh')).toBeInTheDocument();
    expect(within(app).queryByText(/vẫn xem trên web/)).not.toBeInTheDocument();
  });

  it('máy chủ lỗi thì báo lỗi kèm nút thử lại, phần còn lại của trang vẫn dùng được', async () => {
    let fail = true;
    mockApi(
      (call) =>
        call.path.split('?')[0] === '/public/home' && fail ? envelope(500, { errorCode: 'SYSTEM_ERROR', message: 'Đã có lỗi xảy ra. Vui lòng thử lại hoặc liên hệ quản trị viên.' }) : undefined,
      publicApi(),
    );
    const user = userEvent.setup();
    renderApp('/');

    // Lỗi máy chủ được thử lại một lần (sau khoảng 1 giây) rồi mới báo.
    const alert = await screen.findByRole('alert', undefined, { timeout: 4000 });
    expect(alert).toHaveTextContent('Đã có lỗi xảy ra.');
    expect(screen.getByRole('heading', { level: 1, name: 'Khám phá di sản Việt Nam' })).toBeInTheDocument();

    fail = false;
    await user.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Di sản nổi bật' })).toBeInTheDocument();
  }, 10_000);

  it('thẻ nổi bật ghi tỉnh và cấp xếp hạng kèm năm', async () => {
    mockApi(withDetail(), publicApi({ '/public/home': () => envelope(200, { data: { featured: [cardOf()], totalHeritages: 1, byType: [], byRegion: [] } }) }));
    renderApp('/');
    expect(await screen.findByText('Thành phố Huế · Di sản thế giới (UNESCO) 1993')).toBeInTheDocument();
  });

  it('ảnh đầu trang tự động chuyển sang di sản nổi bật tiếp theo sau 3 giây và cho phép chọn ảnh bằng chấm chỉ báo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mockApi(withDetail(), publicApi());
      renderApp('/');

      const hero = (await screen.findByRole('heading', { level: 1, name: 'Khám phá di sản Việt Nam' })).closest('section')!;
      const dots = await within(hero).findAllByRole('button');
      expect(dots.length).toBeGreaterThan(1);
      expect(dots[0]).toHaveAttribute('aria-pressed', 'true');
      expect(dots[1]).toHaveAttribute('aria-pressed', 'false');

      // Tự động chuyển sang slide tiếp theo sau 3 giây.
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(dots[1]).toHaveAttribute('aria-pressed', 'true');

      // Chọn trực tiếp slide đầu tiên bằng chấm chỉ báo.
      act(() => {
        dots[0]!.click();
      });
      expect(dots[0]).toHaveAttribute('aria-pressed', 'true');
    } finally {
      vi.useRealTimers();
    }
  });
});
