import React, { startTransition, useEffect, useState } from 'react';
import { SearchableSelect } from '../../components/shared/SearchableSelect';
import {
  SOUTH_TEM_COLOR_OPTIONS,
  SOUTH_TEM_OPTIONS,
  orderFieldClass,
  southTemColorLabel
} from '../_shared/orderHelpers';

const TEM_OPTIONS = [...SOUTH_TEM_OPTIONS];
const TEM_COLOR_OPTIONS = [...SOUTH_TEM_COLOR_OPTIONS];

function stopRowClick(event: React.SyntheticEvent) {
  event.stopPropagation();
}

type TemPatch = {
  tem?: string;
  mauTem?: string;
  danTem2Dau?: boolean;
};

/** Ô Màu tem. Dùng riêng cho hàng sóng Đơn miền nam (không có Tem độ li và 2 Đầu). */
export function SouthTemColorCell({
  mauTem,
  onPatch,
  showLabels = false
}: {
  mauTem: string;
  onPatch: (patch: TemPatch) => void;
  showLabels?: boolean;
}) {
  const [colorValue, setColorValue] = useState(mauTem);
  useEffect(() => {
    setColorValue(mauTem);
  }, [mauTem]);

  return (
    <div className="min-w-0 space-y-1" onMouseDown={stopRowClick} onClick={stopRowClick}>
      {showLabels ? <span className="block text-[10px] font-black uppercase tracking-wider text-zinc-500">Màu tem</span> : null}
      <SearchableSelect
        value={colorValue}
        onChange={next => {
          setColorValue(next);
          startTransition(() => onPatch({ mauTem: next }));
        }}
        options={TEM_COLOR_OPTIONS}
        placeholder="Màu tem"
        getLabel={item => String(item)}
        getValue={item => String(item)}
        getOptionLabel={item => southTemColorLabel(String(item)) || String(item)}
        getSearchText={item => `${item} ${southTemColorLabel(String(item))}`}
        allowEmpty
        allowCustomValue
        skipUnchangedBlurCommit
        showAllWhenQueryMatchesSelection
        inputClassName={orderFieldClass}
      />
    </div>
  );
}

/**
 * Tem / Màu tem / 2 Đầu ghi vào form sau click.
 * Đơn miền nam đổi ô Độ li ĐM (và kg) theo tem ở nơi nhận patch, không xử lý ở đây.
 */
export function SouthOrderTemCells({
  tem,
  mauTem,
  danTem2Dau,
  onPatch,
  showLabels = false,
  temDisabled = false
}: {
  tem: string;
  mauTem: string;
  danTem2Dau: boolean;
  onPatch: (patch: TemPatch) => void;
  showLabels?: boolean;
  /** Tắt riêng tem độ li; màu tem và 2 Đầu vẫn dùng được. */
  temDisabled?: boolean;
}) {
  const [temValue, setTemValue] = useState(tem);
  const [twoEnds, setTwoEnds] = useState(danTem2Dau);

  useEffect(() => {
    setTemValue(tem);
  }, [tem]);
  useEffect(() => {
    setTwoEnds(danTem2Dau);
  }, [danTem2Dau]);

  const commit = (patch: TemPatch) => {
    startTransition(() => onPatch(patch));
  };

  return (
    <>
      <div className="min-w-0 space-y-1" onMouseDown={stopRowClick} onClick={stopRowClick}>
        {showLabels ? <span className="block text-[10px] font-black uppercase tracking-wider text-zinc-500">Tem</span> : null}
        <SearchableSelect
          value={temDisabled ? '' : temValue}
          disabled={temDisabled}
          onChange={next => {
            setTemValue(next);
            commit({ tem: next });
          }}
          options={TEM_OPTIONS}
          placeholder={temDisabled ? 'ZEM không dán tem' : 'Chọn/nhập tem'}
          getLabel={item => String(item)}
          getValue={item => String(item)}
          allowEmpty
          allowCustomValue
          skipUnchangedBlurCommit
          showAllWhenQueryMatchesSelection
          inputClassName={orderFieldClass}
        />
      </div>
      <SouthTemColorCell mauTem={mauTem} onPatch={onPatch} showLabels={showLabels} />
      <div
        className="min-w-0 space-y-1"
        onMouseDown={stopRowClick}
        onClick={stopRowClick}
      >
        {showLabels ? <span className="block text-[10px] font-black uppercase tracking-wider text-zinc-500">Tùy chọn</span> : null}
        <label className="flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 px-2 text-xs font-bold text-zinc-700 hover:bg-zinc-50" title="Dán Tem 2 Đầu">
          <input
            type="checkbox"
            checked={twoEnds}
            onChange={event => {
              const checked = event.target.checked;
              setTwoEnds(checked);
              commit({ danTem2Dau: checked });
            }}
            className="h-4 w-4 accent-emerald-600"
          />
          2 Đầu
        </label>
      </div>
    </>
  );
}
