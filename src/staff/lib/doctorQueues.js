// Chia hàng chờ khám theo bác sĩ (hàm thuần để test bằng node --test). Mỗi bác sĩ một hàng, nên số thứ tự đánh riêng trong từng hàng.

/**
 * waiting: danh sách chờ khám theo thứ tự server (ưu tiên trước, rồi giờ check-in). limit: tổng số dòng được hiện, chia đều cho
 * các hàng (mỗi hàng ít nhất 3). Trả về [{ key, doctorName, items, total }]: hàng xếp theo tên bác sĩ (tiếng Việt), lượt chưa
 * giao bác sĩ ở cuối; items giữ thứ tự server và chỉ gồm những người được hiện.
 */
export function doctorQueues(waiting, limit = Infinity) {
  const groups = new Map();
  for (const w of waiting) {
    const key = w.doctorId ?? '';
    if (!groups.has(key)) groups.set(key, { key, doctorName: w.doctorId ? w.doctorName || null : null, all: [] });
    groups.get(key).all.push(w);
  }
  const list = [...groups.values()].sort((a, b) => {
    if (!a.key || !b.key) return (a.key ? 0 : 1) - (b.key ? 0 : 1);
    return String(a.doctorName || '').localeCompare(String(b.doctorName || ''), 'vi') || String(a.key).localeCompare(String(b.key));
  });
  const each = list.length ? Math.max(3, Math.floor(limit / list.length)) : 0;
  return list.map(({ key, doctorName, all }) => ({ key, doctorName, items: all.slice(0, each), total: all.length }));
}
