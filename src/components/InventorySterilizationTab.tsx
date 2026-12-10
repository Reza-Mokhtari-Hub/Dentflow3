import React, { useEffect, useState } from "react";
import { Package, Truck, Wrench, ShieldAlert, Plus, ArrowDownUp, CheckCircle2 } from "lucide-react";
import type {
  EquipmentAsset,
  InventoryItem,
  InventoryLedgerEntry,
  PurchaseOrder,
  SterilizationCycle,
  Supplier,
} from "../types/clinic";
import { apiFetch } from "../lib/api";
import { toast } from "../lib/toast";

interface InventorySterilizationTabProps {
  canWriteInventory: boolean;
  canWriteSterilization: boolean;
}

type SubView = "inventory" | "purchasing" | "equipment" | "sterilization";

export default function InventorySterilizationTab({
  canWriteInventory,
  canWriteSterilization,
}: InventorySterilizationTabProps) {
  const [subView, setSubView] = useState<SubView>("inventory");
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [ledger, setLedger] = useState<InventoryLedgerEntry[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [equipment, setEquipment] = useState<EquipmentAsset[]>([]);
  const [cycles, setCycles] = useState<SterilizationCycle[]>([]);
  const [loading, setLoading] = useState(true);

  // Add Item state
  const [newSku, setNewSku] = useState("");
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState<InventoryItem["category"]>("consumable");
  const [newUnit, setNewUnit] = useState("عدد");
  const [newQty, setNewQty] = useState("10");
  const [newMin, setNewMin] = useState("3");
  const [newCost, setNewCost] = useState("250000");

  // Adjust Stock state
  const [adjustItemId, setAdjustItemId] = useState("");
  const [adjustType, setAdjustType] = useState<"receipt" | "consumption" | "adjustment" | "transfer">("consumption");
  const [adjustQty, setAdjustQty] = useState("1");
  const [adjustReason, setAdjustReason] = useState("");

  // Supplier & PO state
  const [supName, setSupName] = useState("");
  const [supPhone, setSupPhone] = useState("");
  const [supCategory, setSupCategory] = useState("تجهیزات و مصرفی دندانپزشکی");
  const [poSupplierId, setPoSupplierId] = useState("");
  const [poItemId, setPoItemId] = useState("");
  const [poQty, setPoQty] = useState("5");
  const [poCost, setPoCost] = useState("300000");

  // Equipment state
  const [eqName, setEqName] = useState("");
  const [eqSerial, setEqSerial] = useState("");
  const [eqCategory, setEqCategory] = useState("یونیت / اتوکلاو");
  const [eqPurchaseDate, setEqPurchaseDate] = useState("1404/01/15");
  const [eqNextService, setEqNextService] = useState("1405/06/01");

  // Sterilization state
  const [cycleNumber, setCycleNumber] = useState("");
  const [autoclaveName, setAutoclaveName] = useState("اتوکلاو کلاس B - اصلی");
  const [cycleDate, setCycleDate] = useState("1405/04/20");
  const [cycleTime, setCycleTime] = useState("10:30");
  const [tempC, setTempC] = useState("134");
  const [pressureBar, setPressureBar] = useState("2.1");
  const [durationMin, setDurationMin] = useState("45");
  const [chemPass, setChemPass] = useState(true);
  const [bioStatus, setBioStatus] = useState<SterilizationCycle["biologicalIndicatorStatus"]>("negative_pass");
  const [packIdsInput, setPackIdsInput] = useState("PK-IMP-01, PK-SURG-02");

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        items: InventoryItem[];
        ledger: InventoryLedgerEntry[];
        suppliers: Supplier[];
        purchaseOrders: PurchaseOrder[];
        equipment: EquipmentAsset[];
        sterilizationCycles: SterilizationCycle[];
      }>("/api/inventory/overview");
      setItems(res.items || []);
      setLedger(res.ledger || []);
      setSuppliers(res.suppliers || []);
      setPurchaseOrders(res.purchaseOrders || []);
      setEquipment(res.equipment || []);
      setCycles(res.sterilizationCycles || []);
      if (!adjustItemId && res.items?.[0]) setAdjustItemId(res.items[0].id);
      if (!poItemId && res.items?.[0]) setPoItemId(res.items[0].id);
      if (!poSupplierId && res.suppliers?.[0]) setPoSupplierId(res.suppliers[0].id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در بارگذاری اطلاعات انبار و استریل");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/inventory/items", {
        method: "POST",
        body: JSON.stringify({
          sku: newSku.trim(),
          name: newName.trim(),
          category: newCategory,
          unit: newUnit.trim(),
          quantityOnHand: Number(newQty),
          minThreshold: Number(newMin),
          unitCost: Number(newCost),
        }),
      });
      toast.success("کالای جدید به انبار اضافه شد.");
      setNewSku("");
      setNewName("");
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت کالا");
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItemId) return;
    try {
      await apiFetch(`/api/inventory/items/${encodeURIComponent(adjustItemId)}/adjust`, {
        method: "POST",
        body: JSON.stringify({
          movementType: adjustType,
          quantity: Number(adjustQty),
          reason: adjustReason.trim() || "ثبت گردش انبار",
        }),
      });
      toast.success("موجودی کالا بروزرسانی و در دفتر کل ثبت شد.");
      setAdjustReason("");
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت گردش انبار");
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/inventory/suppliers", {
        method: "POST",
        body: JSON.stringify({
          name: supName.trim(),
          phone: supPhone.trim(),
          category: supCategory.trim(),
        }),
      });
      toast.success("تامین‌کننده جدید ثبت شد.");
      setSupName("");
      setSupPhone("");
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت تامین‌کننده");
    }
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poSupplierId || !poItemId) return;
    try {
      await apiFetch("/api/inventory/purchase-orders", {
        method: "POST",
        body: JSON.stringify({
          supplierId: poSupplierId,
          items: [{ itemId: poItemId, quantity: Number(poQty), unitCost: Number(poCost) }],
        }),
      });
      toast.success("سفارش خرید ثبت شد.");
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت سفارش خرید");
    }
  };

  const handleReceivePO = async (poId: string) => {
    try {
      await apiFetch(`/api/inventory/purchase-orders/${encodeURIComponent(poId)}/receive`, {
        method: "POST",
      });
      toast.success("سفارش خرید تحویل گرفته شد و موجودی انبار افزایش یافت.");
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در دریافت سفارش خرید");
    }
  };

  const handleAddEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/inventory/equipment", {
        method: "POST",
        body: JSON.stringify({
          name: eqName.trim(),
          serialNumber: eqSerial.trim(),
          category: eqCategory.trim(),
          purchaseDate: eqPurchaseDate.trim(),
          nextServiceDate: eqNextService.trim(),
        }),
      });
      toast.success("تجهیز پزشکی با موفقیت ثبت شد.");
      setEqName("");
      setEqSerial("");
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت تجهیز");
    }
  };

  const handleAddSterilization = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const packs = packIdsInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await apiFetch("/api/inventory/sterilization", {
        method: "POST",
        body: JSON.stringify({
          cycleNumber: cycleNumber.trim() || `B-${Date.now().toString().slice(-4)}`,
          autoclaveName: autoclaveName.trim(),
          date: cycleDate.trim(),
          time: cycleTime.trim(),
          temperatureC: Number(tempC),
          pressureBar: Number(pressureBar),
          durationMin: Number(durationMin),
          chemicalIndicatorPass: chemPass,
          biologicalIndicatorStatus: bioStatus,
          instrumentPackIds: packs.length ? packs : ["PK-GENERAL"],
        }),
      });
      toast.success("چرخه استریلیزاسیون کلاس B ثبت شد.");
      setCycleNumber("");
      await loadOverview();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "خطا در ثبت چرخه استریلیزاسیون");
    }
  };

  const lowStockCount = items.filter((i) => i.quantityOnHand <= i.minThreshold).length;

  return (
    <div className="space-y-6 text-right">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-black text-slate-900 dark:text-white">
            انبار مصرفی، تجهیزات و کنترل عفونت (کلاس B)
          </h3>
          {lowStockCount > 0 && (
            <p className="text-xs font-bold text-rose-600 dark:text-rose-400 mt-1">
              هشدار کسری موجودی: {lowStockCount} قلم کالا در نقطه سفارش قرار دارد.
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: "inventory" as const, label: "انبار و دفتر کل", icon: Package },
            { id: "purchasing" as const, label: "تامین‌کنندگان و خرید", icon: Truck },
            { id: "equipment" as const, label: "تجهیزات و سرویس", icon: Wrench },
            { id: "sterilization" as const, label: "استریلیزاسیون کلاس B", icon: ShieldAlert },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 ${
                  subView === tab.id
                    ? "bg-teal-700 text-white border-teal-700"
                    : "bg-white dark:bg-[#121c20] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="py-10 text-center text-xs text-slate-500">در حال بارگذاری...</div>
      ) : (
        <>
          {subView === "inventory" && (
            <div className="space-y-6">
              {canWriteInventory && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <form
                    onSubmit={handleAddItem}
                    className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 text-xs"
                  >
                    <h4 className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Plus className="w-4 h-4 text-teal-700" />
                      <span>افزودن قلم کالای جدید</span>
                    </h4>
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        dir="ltr"
                        value={newSku}
                        onChange={(e) => setNewSku(e.target.value)}
                        placeholder="کد SKU (مثال: COMP-01)"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono text-left"
                      />
                      <input
                        type="text"
                        required
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="نام کالا"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                      />
                      <select
                        value={newCategory}
                        onChange={(e) => setNewCategory(e.target.value as InventoryItem["category"])}
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
                      >
                        <option value="consumable">مصرفی</option>
                        <option value="implant">ایمپلنت</option>
                        <option value="restorative">ترمیمی و زیبایی</option>
                        <option value="endodontic">اندودانتیکس</option>
                        <option value="anesthetic">بی‌حسی</option>
                        <option value="sterilization">استریل</option>
                      </select>
                      <input
                        type="text"
                        required
                        value={newUnit}
                        onChange={(e) => setNewUnit(e.target.value)}
                        placeholder="واحد (بسته/عدد)"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                      />
                      <input
                        type="number"
                        min={0}
                        value={newQty}
                        onChange={(e) => setNewQty(e.target.value)}
                        placeholder="موجودی اولیه"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                      />
                      <input
                        type="number"
                        min={0}
                        value={newMin}
                        onChange={(e) => setNewMin(e.target.value)}
                        placeholder="حداقل آستانه هشدار"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <input
                      type="number"
                      min={0}
                      value={newCost}
                      onChange={(e) => setNewCost(e.target.value)}
                      placeholder="قیمت واحد (تومان)"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                    />
                    <button type="submit" className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
                      ثبت کالا در انبار
                    </button>
                  </form>

                  <form
                    onSubmit={handleAdjustStock}
                    className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 text-xs"
                  >
                    <h4 className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ArrowDownUp className="w-4 h-4 text-teal-700" />
                      <span>ثبت ورود / مصرف کالا (بدون امکان منفی شدن)</span>
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <select
                        value={adjustItemId}
                        onChange={(e) => setAdjustItemId(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold sm:col-span-2"
                      >
                        {items.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.name} (موجودی: {it.quantityOnHand})
                          </option>
                        ))}
                      </select>
                      <select
                        value={adjustType}
                        onChange={(e) =>
                          setAdjustType(e.target.value as "receipt" | "consumption" | "adjustment" | "transfer")
                        }
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
                      >
                        <option value="consumption">مصرف بالینی (-)</option>
                        <option value="receipt">ورود کالا (+)</option>
                        <option value="adjustment">کسر انبارگردانی (-)</option>
                        <option value="transfer">انتقال بین شعبه (-)</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      <input
                        type="number"
                        min={1}
                        required
                        value={adjustQty}
                        onChange={(e) => setAdjustQty(e.target.value)}
                        placeholder="تعداد"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                      />
                      <input
                        type="text"
                        required
                        value={adjustReason}
                        onChange={(e) => setAdjustReason(e.target.value)}
                        placeholder="شرح علت گردش انبار"
                        className="col-span-2 px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-teal-700 text-white font-extrabold">
                      ثبت در دفتر کل انبار
                    </button>
                  </form>
                </div>
              )}

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl">
                <table className="w-full text-xs text-right">
                  <thead className="bg-slate-50 dark:bg-slate-900/80">
                    <tr>
                      <th className="p-3 font-extrabold">SKU</th>
                      <th className="p-3 font-extrabold">نام کالا</th>
                      <th className="p-3 font-extrabold">دسته</th>
                      <th className="p-3 font-extrabold">موجودی فعلی</th>
                      <th className="p-3 font-extrabold">آستانه هشدار</th>
                      <th className="p-3 font-extrabold">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.map((it) => {
                      const low = it.quantityOnHand <= it.minThreshold;
                      return (
                        <tr key={it.id} className="bg-white dark:bg-[#121c20]">
                          <td dir="ltr" className="p-3 font-mono text-left">{it.sku}</td>
                          <td className="p-3 font-bold">{it.name}</td>
                          <td className="p-3 text-slate-500">{it.category}</td>
                          <td className="p-3 font-extrabold tabular-nums">
                            {it.quantityOnHand} {it.unit}
                          </td>
                          <td className="p-3 tabular-nums">{it.minThreshold}</td>
                          <td className="p-3">
                            {low ? (
                              <span className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold">
                                کمبود موجودی
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold">
                                نرمال
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  گردش‌های ثبت‌شده در دفتر کل انبار (غیرقابل ویرایش)
                </h4>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {ledger.slice(0, 12).map((entry) => (
                    <div
                      key={entry.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white">{entry.itemName}</span>
                        <span className="text-slate-500 mr-2">({entry.reason})</span>
                      </div>
                      <div className="flex items-center gap-3 tabular-nums">
                        <span className={entry.delta >= 0 ? "text-emerald-600 font-extrabold" : "text-rose-600 font-extrabold"}>
                          {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                        </span>
                        <span className="text-slate-500">مانده: {entry.balanceAfter}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {subView === "purchasing" && (
            <div className="space-y-6">
              {canWriteInventory && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
                  <form
                    onSubmit={handleAddSupplier}
                    className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
                  >
                    <h4 className="font-extrabold text-slate-900 dark:text-white">ثبت تامین‌کننده جدید</h4>
                    <input
                      type="text"
                      required
                      value={supName}
                      onChange={(e) => setSupName(e.target.value)}
                      placeholder="نام شرکت تامین‌کننده"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="tel"
                        dir="ltr"
                        required
                        value={supPhone}
                        onChange={(e) => setSupPhone(e.target.value)}
                        placeholder="شماره تماس"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono text-left"
                      />
                      <input
                        type="text"
                        required
                        value={supCategory}
                        onChange={(e) => setSupCategory(e.target.value)}
                        placeholder="حوزه تامین"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <button type="submit" className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
                      ذخیره تامین‌کننده
                    </button>
                  </form>

                  <form
                    onSubmit={handleCreatePO}
                    className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
                  >
                    <h4 className="font-extrabold text-slate-900 dark:text-white">صدور سفارش خرید (PO)</h4>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={poSupplierId}
                        onChange={(e) => setPoSupplierId(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
                      >
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={poItemId}
                        onChange={(e) => setPoItemId(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
                      >
                        {items.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={poQty}
                        onChange={(e) => setPoQty(e.target.value)}
                        placeholder="تعداد سفارش"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                      />
                      <input
                        type="number"
                        min={0}
                        value={poCost}
                        onChange={(e) => setPoCost(e.target.value)}
                        placeholder="قیمت واحد"
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <button type="submit" className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
                      ثبت سفارش خرید
                    </button>
                  </form>
                </div>
              )}

              <div className="space-y-3">
                <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100">سفارش‌های خرید</h4>
                {purchaseOrders.map((po) => (
                  <div
                    key={po.id}
                    className="p-4 rounded-2xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="font-extrabold text-slate-900 dark:text-white">
                        {po.supplierName} — {po.id}
                      </div>
                      <div className="text-slate-500">
                        اقلام: {po.items.map((x) => `${x.itemName} (×${x.quantity})`).join("، ")} • مبلغ کل:{" "}
                        {po.totalCost.toLocaleString("fa-IR")} تومان
                      </div>
                    </div>
                    {po.status === "received" ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        تحویل و انبار شد ({po.receivedAt})
                      </span>
                    ) : (
                      canWriteInventory && (
                        <button
                          type="button"
                          onClick={() => void handleReceivePO(po.id)}
                          className="px-3.5 py-2 rounded-xl bg-teal-700 text-white font-extrabold"
                        >
                          ثبت دریافت کالا و ورود به انبار
                        </button>
                      )
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {subView === "equipment" && (
            <div className="space-y-5 text-xs">
              {canWriteInventory && (
                <form
                  onSubmit={handleAddEquipment}
                  className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5"
                >
                  <input
                    type="text"
                    required
                    value={eqName}
                    onChange={(e) => setEqName(e.target.value)}
                    placeholder="نام تجهیز"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={eqSerial}
                    onChange={(e) => setEqSerial(e.target.value)}
                    placeholder="شماره سریال"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-mono text-left"
                  />
                  <input
                    type="text"
                    required
                    value={eqCategory}
                    onChange={(e) => setEqCategory(e.target.value)}
                    placeholder="دسته تجهیز"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="text"
                    required
                    value={eqNextService}
                    onChange={(e) => setEqNextService(e.target.value)}
                    placeholder="سررسید سرویس بعدی"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                  />
                  <button type="submit" className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
                    ثبت تجهیز
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {equipment.map((eq) => (
                  <div
                    key={eq.id}
                    className="p-4 rounded-2xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-slate-900 dark:text-white">{eq.name}</span>
                      <span className="font-mono text-[11px] text-slate-500">{eq.serialNumber}</span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      دسته: {eq.category} • وضعیت: {eq.status === "operational" ? "آماده به کار" : eq.status}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      خرید: {eq.purchaseDate} • گارانتی تا: {eq.warrantyUntil || "-"} • سرویس بعدی:{" "}
                      {eq.nextServiceDate || "-"}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {subView === "sterilization" && (
            <div className="space-y-5 text-xs">
              {canWriteSterilization && (
                <form
                  onSubmit={handleAddSterilization}
                  className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
                >
                  <h4 className="font-extrabold text-slate-900 dark:text-white">
                    ثبت چرخه استریلیزاسیون اتوکلاو کلاس B
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <input
                      type="text"
                      value={cycleNumber}
                      onChange={(e) => setCycleNumber(e.target.value)}
                      placeholder="کد چرخه (مثال: B-1405-042)"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                    />
                    <input
                      type="text"
                      required
                      value={autoclaveName}
                      onChange={(e) => setAutoclaveName(e.target.value)}
                      placeholder="نام دستگاه اتوکلاو"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                    />
                    <input
                      type="text"
                      required
                      value={cycleDate}
                      onChange={(e) => setCycleDate(e.target.value)}
                      placeholder="تاریخ"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                    />
                    <input
                      type="text"
                      required
                      value={cycleTime}
                      onChange={(e) => setCycleTime(e.target.value)}
                      placeholder="ساعت"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                    />
                    <input
                      type="number"
                      value={tempC}
                      onChange={(e) => setTempC(e.target.value)}
                      placeholder="دما (°C)"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                    />
                    <input
                      type="number"
                      step="0.1"
                      value={pressureBar}
                      onChange={(e) => setPressureBar(e.target.value)}
                      placeholder="فشار (bar)"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                    />
                    <input
                      type="number"
                      value={durationMin}
                      onChange={(e) => setDurationMin(e.target.value)}
                      placeholder="مدت (دقیقه)"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                    />
                    <select
                      value={bioStatus}
                      onChange={(e) =>
                        setBioStatus(e.target.value as SterilizationCycle["biologicalIndicatorStatus"])
                      }
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700 font-bold"
                    >
                      <option value="negative_pass">تست بیولوژیک منفی (موفق)</option>
                      <option value="pending">در انتظار پاسخ کشت</option>
                      <option value="positive_fail">مثبت (نیازمند تکرار)</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="text"
                      value={packIdsInput}
                      onChange={(e) => setPackIdsInput(e.target.value)}
                      placeholder="کد پک‌های ابزار (با کاما جدا شود)"
                      className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-700"
                    />
                    <label className="flex items-center gap-1.5 font-bold">
                      <input
                        type="checkbox"
                        checked={chemPass}
                        onChange={(e) => setChemPass(e.target.checked)}
                      />
                      <span>نشانگر شیمیایی تایید شده</span>
                    </label>
                    <button type="submit" className="px-4 py-2 rounded-xl bg-teal-700 text-white font-extrabold">
                      ثبت چرخه استریل
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-3">
                {cycles.map((c) => (
                  <div
                    key={c.id}
                    className="p-4 rounded-2xl bg-white dark:bg-[#121c20] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="font-extrabold text-slate-900 dark:text-white">
                        چرخه {c.cycleNumber} — {c.autoclaveName}
                      </div>
                      <div className="text-slate-500">
                        {c.date} ساعت {c.time} • دما: {c.temperatureC}°C • فشار: {c.pressureBar} bar •{" "}
                        {c.durationMin} دقیقه • پک‌ها: {c.instrumentPackIds.join("، ")}
                      </div>
                    </div>
                    <div className="text-left space-y-1">
                      <span
                        className={`px-2.5 py-1 rounded-md font-bold block ${
                          c.chemicalIndicatorPass && c.biologicalIndicatorStatus === "negative_pass"
                            ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                            : "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {c.biologicalIndicatorStatus === "negative_pass" ? "تایید استریل کامل" : c.biologicalIndicatorStatus}
                      </span>
                      <span className="text-[11px] text-slate-400 block">اپراتور: {c.operatorName}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
