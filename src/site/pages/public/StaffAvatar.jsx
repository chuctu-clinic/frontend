// Ảnh minh hoạ tạm cho mục "Những người làm việc ở phòng khám" (thay bằng ảnh thật của từng người khi có).
// Sáu người cùng một phong cách: nền kem, vòng tròn màu nhạt, bán thân, cùng bảng màu và độ dày nét.

const SKIN = '#f1c9a5';
const INK = '#3b2a20';
const COAT = '#fffdf8';
const COAT_LINE = '#d9cfc2';
const GREEN = '#2e5b37';
const GREEN_MID = '#3b7145';
const GOLD = '#c9963f';

function Face({ smile = true }) {
  return (
    <>
      <circle cx="91" cy="78" r="2.6" fill={INK} />
      <circle cx="109" cy="78" r="2.6" fill={INK} />
      {smile && <path d="M93 89 Q100 94.5 107 89" stroke="#b5785a" strokeWidth="2.2" fill="none" strokeLinecap="round" />}
    </>
  );
}

/** Thân áo blouse (hoặc áo phẫu thuật khi đổi màu), cổ và đầu. `shirt`: màu áo trong cổ chữ V. */
function Body({ coat = COAT, line = COAT_LINE, shirt = GREEN_MID }) {
  return (
    <>
      <path d="M42 160 C42 124 68 110 100 110 C132 110 158 124 158 160 Z" fill={coat} stroke={line} strokeWidth="2" />
      <path d="M86 111 L100 134 L114 111 Z" fill={shirt} />
      <path d="M86 111 L100 140 L91 160 M114 111 L100 140 L109 160" stroke={line} strokeWidth="2" fill="none" />
      <rect x="92" y="94" width="16" height="19" rx="6" fill={SKIN} />
    </>
  );
}

function Head() {
  return <ellipse cx="100" cy="76" rx="24" ry="27" fill={SKIN} />;
}

function Stethoscope({ color = GREEN }) {
  return (
    <>
      <path d="M85 114 C79 131 86 143 100 143 C114 143 121 131 115 114" stroke={color} strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx="100" cy="147" r="5" fill={color} />
    </>
  );
}

function Glasses() {
  return (
    <g stroke={INK} strokeWidth="2" fill="none">
      <circle cx="91" cy="78" r="6.5" />
      <circle cx="109" cy="78" r="6.5" />
      <path d="M97.5 78 H102.5" />
    </g>
  );
}

/** Từng người: nền (bg), vòng tròn (ring) và các chi tiết riêng (tóc, kính, ống nghe, mũ, tai nghe). */
const VARIANTS = {
  // Bác sĩ trẻ: tóc ngắn, ống nghe
  bacSiTre: {
    bg: '#f4ece0',
    ring: '#dcebd9',
    draw: () => (
      <>
        <Body shirt={GREEN_MID} />
        <Head />
        <path d="M76 72 C75 50 89 44 101 44 C115 44 126 52 124 72 C120 61 110 57 100 57 C90 57 80 62 76 72 Z" fill={INK} />
        <Face />
        <Stethoscope />
      </>
    ),
  },
  // Nữ bác sĩ: tóc dài búi, ống nghe màu vàng
  nuBacSi: {
    bg: '#f7ebd2',
    ring: '#f0dcb4',
    draw: () => (
      <>
        <ellipse cx="100" cy="80" rx="31" ry="34" fill={INK} />
        <Body shirt={GOLD} />
        <Head />
        <circle cx="100" cy="43" r="11" fill={INK} />
        <path d="M76 74 C76 54 88 47 100 47 C112 47 124 54 124 74 C116 64 108 60 100 60 C92 60 84 64 76 74 Z" fill={INK} />
        <Face />
        <Stethoscope color={GOLD} />
      </>
    ),
  },
  // Bác sĩ lớn tuổi: tóc bạc, kính, râu
  bacSiLonTuoi: {
    bg: '#efe7da',
    ring: '#e3ddd2',
    draw: () => (
      <>
        <Body shirt={GREEN} />
        <Head />
        <path d="M76 74 C74 54 88 46 100 46 C112 46 126 54 124 74 C121 66 116 62 112 61 C104 66 92 64 84 61 C80 64 77 68 76 74 Z" fill="#c9c2b8" />
        <path d="M80 84 C82 104 92 107 100 107 C108 107 118 104 120 84 C113 95 87 95 80 84 Z" fill="#d8d1c7" />
        <Face smile={false} />
        <Glasses />
        <Stethoscope />
      </>
    ),
  },
  // Kỹ thuật viên nam: áo xanh, mũ trùm tóc
  ktvNam: {
    bg: '#e7efe4',
    ring: '#cfe3cc',
    draw: () => (
      <>
        <Body coat={GREEN_MID} line={GREEN} shirt="#2b4f32" />
        <Head />
        <path d="M75 70 C75 49 88 43 100 43 C112 43 125 49 125 70 C116 64 108 62 100 62 C92 62 84 64 75 70 Z" fill="#8fbf94" />
        <path d="M75 70 C84 64 92 62 100 62 C108 62 116 64 125 70" stroke={GREEN} strokeWidth="2" fill="none" />
        <Face />
      </>
    ),
  },
  // Nữ tiếp đón: tóc ngắn ngang vai, tai nghe
  tiepDon: {
    bg: '#f6e9e4',
    ring: '#efd6cc',
    draw: () => (
      <>
        <path d="M72 96 C68 62 82 46 100 46 C118 46 132 62 128 96 C122 100 118 98 116 92 L84 92 C82 98 78 100 72 96 Z" fill="#5a3d2c" />
        <Body shirt={GOLD} />
        <Head />
        <path d="M76 72 C78 54 88 49 100 49 C112 49 122 54 124 72 C114 62 104 60 92 62 C86 64 80 67 76 72 Z" fill="#5a3d2c" />
        <Face />
        <path d="M74 78 C74 52 126 52 126 78" stroke={GREEN} strokeWidth="3" fill="none" />
        <rect x="70" y="74" width="8" height="13" rx="3" fill={GREEN} />
        <rect x="122" y="74" width="8" height="13" rx="3" fill={GREEN} />
        <path d="M74 87 C76 96 84 99 92 98" stroke={GREEN} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  // Kỹ thuật viên nữ: tóc buộc đuôi ngựa, áo xanh
  ktvNu: {
    bg: '#eaf0e6',
    ring: '#d6e6d1',
    draw: () => (
      <>
        <path d="M118 60 C138 66 140 92 128 108 C130 92 126 78 116 70 Z" fill={INK} />
        <Body coat={GREEN_MID} line={GREEN} shirt="#2b4f32" />
        <Head />
        <path d="M76 74 C75 53 88 46 100 46 C113 46 125 53 124 72 C116 61 106 58 96 59 C88 60 81 65 76 74 Z" fill={INK} />
        <circle cx="121" cy="62" r="4" fill={GOLD} />
        <Face />
      </>
    ),
  },
};

export const STAFF_VARIANTS = Object.keys(VARIANTS);

export function StaffAvatar({ variant }) {
  const v = VARIANTS[variant] || VARIANTS.bacSiTre;
  return (
    <svg className="i-person-art" viewBox="0 0 200 160" role="presentation" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMax slice">
      <rect width="200" height="160" fill={v.bg} />
      <circle cx="100" cy="92" r="60" fill={v.ring} />
      {v.draw()}
    </svg>
  );
}
