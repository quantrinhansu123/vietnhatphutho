import { useEffect, useState } from 'react';
import { ArrowRight, Check, Circle, Layers, Pause, Play, RotateCcw, Scissors, Warehouse } from 'lucide-react';

const scenes = [
  { title: 'Gợi ý phương án cắt', caption: 'Hệ thống tìm cuộn phù hợp với quy cách và số lượng cần cắt.', icon: Scissors, status: 'Đã có phương án' },
  { title: 'Ưu tiên cuộn cũ và cuộn dở', caption: 'Cuộn dở được đưa lên đầu danh sách nguồn phù hợp.', icon: Layers, status: 'Ưu tiên cuộn dở' },
  { title: 'Chọn lại cuộn nguồn', caption: 'Người lập lệnh có thể đổi sang một cuộn đủ quy cách.', icon: Layers, status: 'Đã đổi cuộn nguồn' },
  { title: 'Xác nhận phương án', caption: 'Kho thực hiện theo quy cách và cuộn nguồn trên lệnh đã xác nhận.', icon: Scissors, status: 'Đã xác nhận lệnh' },
  { title: 'Kho xác nhận đã cắt', caption: 'Khi kho xác nhận, hệ thống tự trừ lùi 10 m đã cắt và cập nhật 20 m còn lại vào tồn kho.', icon: Warehouse, status: 'Đã cắt' }
] as const;

export function CatLePhoneDemo() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (step === scenes.length - 1) setPlaying(false);
      else setStep(step + 1);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [playing, step]);

  return (
    <div className="mx-auto w-full max-w-[1800px]">
      <div className="mb-5 flex justify-center gap-3">
        <button type="button" aria-label="Phát lại từ đầu" onClick={() => { setStep(0); setPlaying(true); }} className="rounded-lg border border-zinc-300 bg-white p-2"><RotateCcw className="h-5 w-5" /></button>
        <button type="button" onClick={() => { if (!playing && step === scenes.length - 1) setStep(0); setPlaying(!playing); }}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white">
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{playing ? 'Tạm dừng' : 'Phát demo'}
        </button>
      </div>
      <ol aria-label="Năm bước cắt lẻ" className="grid gap-6 sm:grid-cols-2 xl:grid-cols-5">
        {scenes.map((scene, index) => {
          const Icon = scene.icon;
          const selectedRoll = index >= 2 ? 1 : 0;
          return (
            <li key={scene.title} aria-current={index === step ? 'step' : undefined} className="relative flex min-w-0 flex-col items-center gap-3">
              <button type="button" aria-label={scene.title} onClick={() => { setPlaying(false); setStep(index); }}
                className={`grid h-11 w-11 place-items-center rounded-full bg-emerald-700 text-xl font-black text-white ${index === step ? 'ring-4 ring-emerald-300' : ''}`}>{index + 1}</button>
              <div className={`relative flex min-h-[410px] w-full max-w-[360px] flex-col overflow-hidden rounded-[24px] border-[6px] border-zinc-900 bg-white shadow-lg ${index === step ? 'ring-4 ring-emerald-300' : ''}`}>
                <div aria-hidden="true" className="absolute left-1/2 top-0 h-3 w-16 -translate-x-1/2 rounded-b-xl bg-zinc-900" />
                <h3 className="flex min-h-20 items-center justify-center bg-blue-800 px-2 pb-3 pt-5 text-center text-base font-black text-white 2xl:text-xl">{scene.title}</h3>
                <div className="flex flex-1 flex-col gap-3 p-3">
                  {index === 0 && <p className="rounded-lg bg-sky-100 p-3 text-center font-bold text-blue-950">Nhựa đặc 3 mm · Khổ 1,22 m<br />Cần cắt 10 m</p>}
                  {index < 3 && ['Cuộn A', 'Cuộn B', 'Cuộn C'].map((roll, rollIndex) => (
                    <div key={roll} className={`flex items-center gap-2 rounded-lg p-2 font-bold text-blue-950 ${selectedRoll === rollIndex ? 'bg-emerald-100' : 'bg-sky-50'}`}>
                      {index === 2 ? (selectedRoll === rollIndex ? <Check className="h-5 w-5 shrink-0 text-emerald-700" /> : <Circle className="h-5 w-5 shrink-0 text-zinc-500" />) : <Layers aria-hidden="true" className="h-6 w-6 shrink-0 text-blue-700" />}
                      <span>{roll}{index === 1 && <small className="block font-semibold">{['Cuộn dở · 18 m', 'Cuộn cũ · 30 m', 'Cuộn mới · 30 m'][rollIndex]}</small>}</span>
                    </div>
                  ))}
                  {index === 3 && <div className="rounded-xl border-2 border-blue-300 bg-sky-50 p-4 text-center text-blue-950"><p className="text-xl font-black">Cuộn B · 10 m</p><p className="mt-1 font-bold">3 mm × 1,22 m</p><p className="mt-3 text-sm">Cắt theo đúng lệnh</p></div>}
                  {index === 4 && <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl bg-emerald-50 p-3 text-center text-emerald-900">
                    <Warehouse aria-hidden="true" className="h-10 w-10" />
                    <p className="text-xl font-black">Đã cắt xong</p>
                    <dl className="w-full space-y-2 text-left text-sm font-semibold">
                      <div className="flex justify-between gap-2"><dt>Cuộn B trước cắt</dt><dd className="shrink-0 font-black">30 m</dd></div>
                      <div className="flex justify-between gap-2"><dt>Tự trừ phần đã cắt</dt><dd className="shrink-0 font-black">−10 m</dd></div>
                      <div className="flex justify-between gap-2 border-t border-emerald-200 pt-2"><dt>Tồn cuộn còn lại</dt><dd className="shrink-0 font-black">20 m</dd></div>
                    </dl>
                  </div>}
                  <div className="mt-auto flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-2 py-3 text-center text-sm font-bold text-white">
                    <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />{index === 2 ? 'Lưu thay đổi' : index === 3 ? 'Xác nhận cắt' : index === 4 ? 'Hoàn tất' : scene.status}
                  </div>
                </div>
              </div>
              <p className="w-full max-w-[360px] rounded-xl bg-emerald-50 p-3 text-center text-sm font-semibold text-emerald-950">{scene.caption}</p>
              {index < scenes.length - 1 && <ArrowRight aria-hidden="true" className="absolute -right-6 top-1/2 hidden h-6 w-6 text-emerald-700 xl:block" />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
