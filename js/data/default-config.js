export const STORAGE_CONFIG_KEY = 'minang_wedding_config_v1';
export const STORAGE_WISHES_KEY = 'minang_wedding_wishes_v1';
export const STORAGE_GUESTS_KEY = 'minang_wedding_guests_v1';

/**
 * Normalize Indonesian/international phone number for wa.me/<digits>
 * e.g. "0812-3456-7890" -> "6281234567890", "+62 812..." -> "62812..."
 */
export function normalizeWhatsAppNumber(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  } else if (digits.startsWith('8')) {
    digits = '62' + digits;
  }
  return digits;
}

export function buildInvitationShareUrl(baseHref, guestName, themeId) {
  const url = new URL('./index.html', baseHref);
  url.search = '';
  if (guestName && guestName.trim()) {
    url.searchParams.set('to', guestName.trim());
  }
  if (themeId) {
    url.searchParams.set('theme', themeId);
  }
  return url.toString();
}

export const DEFAULT_CONFIG = {
  themeId: 'minang-marawa',
  audioMode: 'synth',
  audioVolume: 0.65,
  culturalLabel: 'Baralek Gadang • The Wedding of',
  pepatahTag: '“Adat Basandi Syarak, Syarak Basandi Kitabullah”',
  groomNick: 'Rizky',
  brideNick: 'Aulia',
  groomFullName: 'Rizky Pratama, S.T.',
  brideFullName: 'Aulia Rahmi, S.Kom.',
  groomParents: 'Putra kedua dari Bapak H. Darwis Malin Mudo & Ibu Hj. Ratna Sari',
  brideParents: 'Putri sulung dari Bapak Ir. Syahrul Sutan Palembang & Ibu Dra. Melati Putri',
  groomOrigin: 'Asal: Bukittinggi, Sumatera Barat',
  brideOrigin: 'Asal: Padang, Sumatera Barat',
  groomHandle: '@rizky.pratama',
  brideHandle: '@aulia.rahmi',
  groomIg: 'https://instagram.com',
  brideIg: 'https://instagram.com',

  heroImage: './assets/images/hero-minang.svg',
  groomImage: './assets/images/groom-minang.svg',
  brideImage: './assets/images/bride-minang.svg',

  eventIso: '2026-12-20T08:30',
  cityLabel: 'Padang, Sumatera Barat',

  akadDate: 'Sabtu, 20 Desember 2026',
  akadTime: '08.30 – 10.00 WIB',
  akadVenue: 'Masjid Raya Sumatera Barat',
  akadAddress: 'Jl. Khatib Sulaiman, Alai Parak Kopi, Padang',
  akadMapUrl: 'https://maps.google.com/?q=Masjid+Raya+Sumatera+Barat+Padang',

  resepsiDate: 'Sabtu, 20 Desember 2026',
  resepsiTime: '11.00 – 16.00 WIB',
  resepsiVenue: 'Ballroom Pangeran Beach Hotel',
  resepsiAddress: 'Jl. Ir. H. Juanda No. 79, Padang Barat, Kota Padang',
  resepsiMapUrl: 'https://maps.google.com/?q=Pangeran+Beach+Hotel+Padang',

  dressCodeText: 'Sentuhan Marun, Emas, atau Busana Tradisional / Batik Rapi',
  footerFamily: 'Keluarga Besar Bapak H. Darwis & Bapak Ir. Syahrul',
  giftAddress: 'Rumah Gadang Keluarga Aulia — Jl. Sudirman No. 45, Padang, Sumatera Barat 25113',

  loveStory: [
    {
      date: 'Oktober 2022',
      title: 'Pertemuan Pertama',
      text: 'Berawal dari sebuah acara komunitas teknologi di Kota Padang, perkenalan singkat tumbuh menjadi persahabatan yang hangat dan penuh kecocokan.'
    },
    {
      date: 'Juli 2025',
      title: 'Mareteng / Lamaran Keluarga',
      text: 'Kedua keluarga besar bertemu dalam suasana penuh kekeluargaan adat Minangkabau untuk merajut niat baik menuju mahligai rumah tangga.'
    },
    {
      date: 'Desember 2026',
      title: 'Manjapuik Marapulai & Baralek',
      text: 'Dengan memohon ridho Allah SWT serta restu orang tua dan sanak saudara, kami melangkah menuju ikatan suci pernikahan.'
    }
  ],

  gallery: [
    {
      src: './assets/images/hero-minang.svg',
      caption: 'Busana Pengantin Adat Minangkabau — Pelaminan Agung',
      wide: true
    },
    {
      src: './assets/images/groom-minang.svg',
      caption: 'Marapulai dalam balutan Deta & Songket Emas',
      wide: false
    },
    {
      src: './assets/images/bride-minang.svg',
      caption: 'Anak Daro dengan mahkota Suntiang Gadang',
      wide: false
    },
    {
      src: './assets/images/rumah-gadang.svg',
      caption: 'Rumah Gadang Bagonjong di Senja Ranah Minang',
      wide: true
    }
  ],

  banks: [
    {
      bank: 'Bank Nagari (BPD Sumbar)',
      number: '2100 0210 8842 19',
      holder: 'a.n. Rizky Pratama'
    },
    {
      bank: 'Bank Syariah Indonesia (BSI)',
      number: '7145 8920 1134',
      holder: 'a.n. Aulia Rahmi'
    }
  ]
};

export const DEFAULT_WISHES = [
  {
    id: 'w1',
    name: 'Uda Fadli & Uni Nisa',
    status: 'hadir',
    pax: '2',
    message: 'Barakallahu lakuma wa baraka ‘alaikuma! Selamat menempuh hidup baru Rizky & Aulia, semoga sakinah mawaddah warahmah sampai ke surga.',
    createdAt: '2 jam lalu'
  },
  {
    id: 'w2',
    name: 'Kel. Bpk. Hendra Sutan Mudo',
    status: 'hadir',
    pax: '4',
    message: 'Alhamdulillah, selamat untuk ananda berdua. InsyaAllah kami sekeluarga dari Bukittinggi hadir meramaikan Baralek Gadang.',
    createdAt: '5 jam lalu'
  },
  {
    id: 'w3',
    name: 'Rani Kusuma',
    status: 'ragu',
    pax: '1',
    message: 'Happy wedding Aulia sayang! Semoga acaranya lancar penuh berkah. Aku usahakan pulang ke Padang weekend itu yaa.',
    createdAt: '1 hari lalu'
  }
];
