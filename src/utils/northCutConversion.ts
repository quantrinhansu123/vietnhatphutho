/** Map the finished-product measurements stored directly in san_pham_mb. */
export function northCutConversion(row: Record<string, unknown>) {
  const positive = (value: unknown) => {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : null;
  };

  return {
    kho_tam_rong_m: positive(row.kho_tam_rong) ?? positive(row.kho_rong_m),
    kho_tam_dai_m: positive(row.kho_tam_dai),
    kho_cuon_rong_m: positive(row.kho_cuon_rong),
    kho_cuon_dai_m: positive(row.kho_cuon_dai),
    dien_tich_m2: positive(row.kho_dien_tich),
    trong_luong_kg_m_dai: positive(row.trong_luong_kg_1_m_dai),
    trong_luong_kg_m2: positive(row.trong_luong_kg_m2),
    trong_luong_kg_tam: positive(row.trong_luong_kg_tam) ?? positive(row.trong_luong_kg_cay),
    trong_luong_kg_cuon: positive(row.trong_luong_kg_cuon)
  };
}
