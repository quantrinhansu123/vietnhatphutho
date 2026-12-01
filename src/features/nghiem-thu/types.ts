export type NghiemThuImage = {
  url: string;
  public_id: string;
};

export type NghiemThuRecord = {
  id: string;
  ngay_thoi_gian: string;
  mo_ta_van_de: string;
  phuong_an_giai_quyet: string;
  ngay_hoan_thanh: string;
  anh_minh_hoa: NghiemThuImage[];
  nguoi_lap: string;
  created_at?: string;
  updated_at?: string;
};

export type NghiemThuFormState = {
  ngay: string;
  gio: string;
  mo_ta_van_de: string;
  phuong_an_giai_quyet: string;
  ngay_hoan_thanh: string;
  anh_minh_hoa: NghiemThuImage[];
  nguoi_lap: string;
};
