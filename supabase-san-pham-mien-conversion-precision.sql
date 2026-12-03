-- Preserve the full numeric precision from the North/South master workbooks.
-- Existing numeric columns with a fixed scale (for example numeric(12,3))
-- silently round Excel values such as 1.466018519 to 1.466.
-- This migration widens conversion columns only; it does not change row data.

alter table public.san_pham_mb
  alter column kho_tam_rong type numeric using kho_tam_rong::numeric,
  alter column kho_tam_dai type numeric using kho_tam_dai::numeric,
  alter column kho_cuon_rong type numeric using kho_cuon_rong::numeric,
  alter column kho_cuon_dai type numeric using kho_cuon_dai::numeric,
  alter column kho_dien_tich type numeric using kho_dien_tich::numeric,
  alter column trong_luong_kg_1_m_dai type numeric using trong_luong_kg_1_m_dai::numeric,
  alter column trong_luong_kg_m2 type numeric using trong_luong_kg_m2::numeric,
  alter column trong_luong_kg_tam type numeric using trong_luong_kg_tam::numeric,
  alter column trong_luong_kg_cuon type numeric using trong_luong_kg_cuon::numeric;

alter table public.san_pham_mn
  alter column kho_tam_dai type numeric using kho_tam_dai::numeric,
  alter column kho_cuon_rong type numeric using kho_cuon_rong::numeric,
  alter column kho_cuon_dai type numeric using kho_cuon_dai::numeric,
  alter column kho_dien_tich type numeric using kho_dien_tich::numeric,
  alter column trong_luong_kg_1_m_dai type numeric using trong_luong_kg_1_m_dai::numeric,
  alter column trong_luong_kg_m2 type numeric using trong_luong_kg_m2::numeric,
  alter column trong_luong_kg_tam type numeric using trong_luong_kg_tam::numeric,
  alter column trong_luong_kg_cuon type numeric using trong_luong_kg_cuon::numeric;

-- Verify all conversion fields are unrestricted NUMERIC (numeric_scale is NULL).
select table_name, column_name, data_type, numeric_precision, numeric_scale
from information_schema.columns
where table_schema = 'public'
  and table_name in ('san_pham_mb', 'san_pham_mn')
  and column_name in (
    'kho_tam_rong', 'kho_tam_dai', 'kho_cuon_rong', 'kho_cuon_dai', 'kho_dien_tich',
    'trong_luong_kg_1_m_dai', 'trong_luong_kg_m2', 'trong_luong_kg_tam', 'trong_luong_kg_cuon'
  )
order by table_name, column_name;
