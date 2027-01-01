(function () {
  'use strict';

  var TOOLS = ['stock', 'unit', 'discount', 'interest', 'severance', 'jobseek', 'weekly', 'annual', 'rent'];

  /* 단위 정보 — kg는 g, L는 ml로 자동 환산하고 기준량(100g·100ml·1개·10매·10m)당 가격을 계산한다. */
  var UNIT_INFO = {
    g: { family: 'mass', factor: 1, per: 100, perLabel: '100g', baseSuffix: 'g' },
    kg: { family: 'mass', factor: 1000, per: 100, perLabel: '100g', baseSuffix: 'g' },
    ml: { family: 'volume', factor: 1, per: 100, perLabel: '100ml', baseSuffix: 'ml' },
    L: { family: 'volume', factor: 1000, per: 100, perLabel: '100ml', baseSuffix: 'ml' },
    ea: { family: 'count', factor: 1, per: 1, perLabel: '1개', baseSuffix: '개' },
    sheet: { family: 'sheet', factor: 1, per: 10, perLabel: '10매', baseSuffix: '매' },
    m: { family: 'length', factor: 1, per: 10, perLabel: '10m', baseSuffix: 'm' }
  };

  var TAX_LABELS = { '15.4': '일반과세 15.4%', '9.5': '세금우대 9.5%', '0': '비과세 0%' };

  /* 2026·2027 최저시급(고용노동부 고시 제2025-47호·제2026-60호)과 구직급여 상·하한 */
  var MIN_WAGE = { y2026: 10320, y2027: 10700 };
  var JOBSEEK = {
    '2026': { minWage: 10320, upper: 68100, amendmentUpper: null },
    '2027': { minWage: 10700, upper: 68100, amendmentUpper: 70568 }
  };
  var JOBSEEK_DAYS = {
    lt1: [120, 120], y1to3: [150, 180], y3to5: [180, 210], y5to10: [210, 240], gte10: [240, 270]
  };
  var JOBSEEK_TENURE_LABEL = {
    lt1: '1년 미만', y1to3: '1년 이상 3년 미만', y3to5: '3년 이상 5년 미만', y5to10: '5년 이상 10년 미만', gte10: '10년 이상'
  };
  var JOBSEEK_AGE_LABEL = { under50: '50세 미만', over50: '50세 이상·장애인' };

  /* 주택임대차보호법 시행령 제9조: 기준금리(2026.11.26 3.25%) + 2.0%p = 5.25% (연 10%와 중 낮은 쪽) */
  var RENT_CAP = 5.25;
  var ANNUAL_WAGE_DEFAULT = { monthly: '3000000', hourly: '12000' };

  var DEFAULTS = {
    stock: { avg: '52000', qty: '100', add_price: '45000', add_qty: '50', price: '46000', fee: '0' },
    unit: { a_price: '3200', a_amt: '500', a_unit: 'g', a_bundle: '1', b_price: '4100', b_amt: '1', b_unit: 'kg', b_bundle: '1' },
    discount: { list_price: '39900', base_rate: '20', coupon: '3000', card_rate: '5', ship: '0', point: '1500' },
    interest: { mode: 'deposit', principal: '10000000', rate: '3.5', months: '12', method: 'simple', tax: '15.4' },
    severance: { wage: '9000000', days3: '92', tenure: '1095' },
    jobseek: { wage: '9000000', days3: '92', hours: '8', tenure: 'y3to5', age: 'under50', year: '2026' },
    weekly: { wage: '10320', hours: '20' },
    annual: { mode: 'monthly', wage: '3000000', hours: '8', days: '5' },
    rent: { dir: 'd2r', rate: '5.25', dFrom: '100000000', dTo: '70000000', base: '30000000', monthly: '500000' }
  };

  var INTEREST_PRINCIPAL_DEFAULT = { deposit: '10000000', savings: '500000' };

  /* ---------- 숫자 변환·포맷 ---------- */

  function toNum(v) {
    if (v === null || v === undefined) return 0;
    var s = String(v).replace(/,/g, '').trim();
    if (!s) return 0;
    var n = Number(s);
    return isFinite(n) ? n : 0;
  }

  function toOptNum(v) {
    if (v === null || v === undefined) return null;
    var s = String(v).replace(/,/g, '').trim();
    if (!s) return null;
    var n = Number(s);
    return isFinite(n) ? n : null;
  }

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function round2(v) {
    var eps = v >= 0 ? 1e-9 : -1e-9;
    return Math.round((v + eps) * 100) / 100;
  }

  function fmtNum(v, maxDigits) {
    if (v === null || v === undefined || !isFinite(v)) return '—';
    var d = (maxDigits === undefined) ? 2 : maxDigits;
    var p = Math.pow(10, d);
    var r = Math.round((v + (v >= 0 ? 1e-9 : -1e-9)) * p) / p;
    if (Object.is(r, -0) || r === 0) r = 0;
    return r.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  }

  function fmtWon(v) { return fmtNum(v, 2) + '원'; }
  function fmtWonInt(v) { return fmtNum(Math.round(v), 0) + '원'; }

  function fmtSignedWon(v) {
    var r = round2(v);
    if (r === 0) return '0원';
    return (r > 0 ? '+' : '−') + fmtNum(Math.abs(r), 2) + '원';
  }

  function fmtSignedPct(v) {
    var r = round2(v);
    if (r === 0) return '0%';
    return (r > 0 ? '+' : '−') + fmtNum(Math.abs(r), 2) + '%';
  }

  /* ---------- 1. 주식 물타기·평단가 ---------- */

  function calcStock(i) {
    var p1 = Math.max(0, toNum(i.avg));
    var q1 = Math.max(0, toNum(i.qty));
    var p2 = Math.max(0, toNum(i.addPrice));
    var q2 = Math.max(0, toNum(i.addQty));
    var fee = Math.max(0, toNum(i.fee));
    var price = (i.price === null || i.price === undefined) ? null : Math.max(0, toNum(i.price));

    var baseCost = p1 * q1;
    var addCost = p2 * q2;
    var feeAmount = addCost * fee / 100;
    var addCostWithFee = addCost + feeAmount;
    var totalQty = q1 + q2;
    var totalCost = baseCost + addCostWithFee;
    var newAvg = totalQty > 0 ? totalCost / totalQty : 0;
    var change = newAvg - p1;
    var changePct = p1 > 0 ? change / p1 * 100 : 0;

    var out = {
      p1: p1, q1: q1, p2: p2, q2: q2, fee: fee,
      baseCost: baseCost, addCost: addCost, feeAmount: feeAmount, addCostWithFee: addCostWithFee,
      totalQty: totalQty, totalCost: totalCost, newAvg: newAvg, change: change, changePct: changePct,
      hasPrice: price !== null && price > 0 && totalQty > 0
    };
    if (out.hasPrice) {
      out.price = price;
      out.evalAmount = price * totalQty;
      out.profit = out.evalAmount - totalCost;
      out.profitPct = totalCost > 0 ? out.profit / totalCost * 100 : 0;
      out.recoveryPct = (newAvg - price) / price * 100;
    }
    return out;
  }

  /* ---------- 2. 단가(가성비) 비교 ---------- */

  function unitSide(x) {
    var info = UNIT_INFO[x.unit] || UNIT_INFO.ea;
    var price = Math.max(0, toNum(x.price));
    var amount = Math.max(0, toNum(x.amount));
    var bundle = Math.max(0, toNum(x.bundle));
    var totalBase = amount * bundle * info.factor;
    var perPrice = totalBase > 0 ? (price / totalBase) * info.per : null;
    return {
      price: price, amount: amount, bundle: bundle, unit: x.unit,
      family: info.family, per: info.per, perLabel: info.perLabel, baseSuffix: info.baseSuffix,
      totalBase: totalBase, perPrice: perPrice
    };
  }

  function calcUnit(a, b) {
    var A = unitSide(a);
    var B = unitSide(b);
    var comparable = A.family === B.family && A.perPrice !== null && B.perPrice !== null;
    var out = { a: A, b: B, comparable: comparable, winner: null, diff: null, diffPct: null, perLabel: A.perLabel };
    if (!comparable) return out;
    var gap = A.perPrice - B.perPrice;
    if (Math.abs(gap) < 1e-9) {
      out.winner = 'tie';
      out.diff = 0;
      out.diffPct = 0;
    } else if (gap < 0) {
      out.winner = 'a';
      out.diff = B.perPrice - A.perPrice;
      out.diffPct = (B.perPrice - A.perPrice) / B.perPrice * 100;
    } else {
      out.winner = 'b';
      out.diff = A.perPrice - B.perPrice;
      out.diffPct = (A.perPrice - B.perPrice) / A.perPrice * 100;
    }
    return out;
  }

  /* ---------- 3. 할인율·실구매가 ---------- */

  function calcDiscount(i) {
    var price = Math.max(0, toNum(i.price));
    var baseRate = clamp(toNum(i.baseRate), 0, 100);
    var coupon = Math.max(0, toNum(i.coupon));
    var cardRate = clamp(toNum(i.cardRate), 0, 100);
    var shipping = Math.max(0, toNum(i.shipping));
    var points = Math.max(0, toNum(i.points));

    var afterBase = price * (1 - baseRate / 100);
    var baseOff = price - afterBase;
    var afterCoupon = Math.max(0, afterBase - coupon);
    var couponOff = afterBase - afterCoupon;
    var afterCard = afterCoupon * (1 - cardRate / 100);
    var cardOff = afterCoupon - afterCard;
    var productPay = afterCard;
    var finalPay = productPay + shipping;
    var effective = Math.max(0, finalPay - points);
    var saved = price - productPay + points;
    var savedPct = price > 0 ? saved / price * 100 : 0;

    return {
      price: price, baseRate: baseRate, coupon: coupon, cardRate: cardRate, shipping: shipping, points: points,
      afterBase: afterBase, baseOff: baseOff, afterCoupon: afterCoupon, couponOff: couponOff,
      afterCard: afterCard, cardOff: cardOff, productPay: productPay, finalPay: finalPay,
      effective: effective, saved: saved, savedPct: savedPct
    };
  }

  /* ---------- 4. 예·적금 세후 이자 ---------- */

  function calcInterest(i) {
    var mode = i.mode === 'savings' ? 'savings' : 'deposit';
    var principal = Math.max(0, toNum(i.principal));
    var rate = Math.max(0, toNum(i.rate));
    var months = Math.max(0, Math.round(toNum(i.months)));
    var method = mode === 'savings' ? 'simple' : (i.method === 'compound' ? 'compound' : 'simple');
    var taxRate = clamp(toNum(i.taxRate), 0, 100);
    var r = rate / 100;

    var principalTotal;
    var pretaxRaw;
    if (mode === 'savings') {
      principalTotal = principal * months;
      pretaxRaw = principal * (r / 12) * (months * (months + 1) / 2);
    } else {
      principalTotal = principal;
      if (method === 'compound') pretaxRaw = principal * (Math.pow(1 + r / 12, months) - 1);
      else pretaxRaw = principal * r * (months / 12);
    }
    var pretax = Math.round(pretaxRaw + 1e-9);
    var tax = Math.round(pretax * taxRate / 100 + 1e-9);
    var net = pretax - tax;
    var maturity = principalTotal + net;

    return {
      mode: mode, principal: principal, rate: rate, months: months, method: method, taxRate: taxRate,
      principalTotal: principalTotal, pretaxRaw: pretaxRaw, pretax: pretax, tax: tax, net: net, maturity: maturity
    };
  }

  /* ---------- 5. 퇴직금 ---------- */

  function calcSeverance(i) {
    var wage3 = Math.max(0, toNum(i.wage));
    var days3 = Math.max(0, Math.round(toNum(i.days3)));
    var tenure = Math.max(0, Math.round(toNum(i.tenure)));
    var valid = wage3 > 0 && days3 > 0 && tenure > 0;
    var dailyAvg = days3 > 0 ? wage3 / days3 : 0;
    var thirty = dailyAvg * 30;
    var eligible = tenure >= 365;
    var amount = (valid && eligible) ? dailyAvg * 30 * tenure / 365 : 0;
    return {
      wage3: wage3, days3: days3, tenure: tenure, valid: valid, eligible: eligible,
      dailyAvg: dailyAvg, thirty: thirty, years: tenure / 365, amount: amount
    };
  }

  /* ---------- 6. 실업급여(구직급여) ---------- */

  function calcJobseek(i) {
    var year = i.year === '2027' ? '2027' : '2026';
    var cfg = JOBSEEK[year];
    var wage3 = Math.max(0, toNum(i.wage));
    var days3 = Math.max(0, Math.round(toNum(i.days3)));
    var hours = clamp(toNum(i.hours), 0, 24);
    var tenureKey = JOBSEEK_DAYS[i.tenure] ? i.tenure : 'y3to5';
    var ageKey = i.age === 'over50' ? 'over50' : 'under50';
    var valid = wage3 > 0 && days3 > 0 && hours > 0;
    var base = days3 > 0 ? wage3 / days3 : 0;
    var sixty = base * 0.6;
    var lower = Math.floor(cfg.minWage * hours * 0.8 + 1e-9);
    var upper = cfg.upper;
    var capped = Math.min(sixty, upper);
    var daily = valid ? Math.max(capped, lower) : 0;
    var band = 'normal';
    if (valid) {
      if (capped <= lower) band = 'lower';
      else if (sixty > upper) band = 'upper';
    }
    var days = JOBSEEK_DAYS[tenureKey][ageKey === 'over50' ? 1 : 0];
    return {
      year: year, config: cfg, wage3: wage3, days3: days3, hours: hours,
      tenureKey: tenureKey, ageKey: ageKey, valid: valid,
      base: base, sixty: sixty, lower: lower, upper: upper,
      daily: daily, days: days, total: daily * days, band: band
    };
  }

  /* ---------- 7. 주휴수당 ---------- */

  function calcWeekly(i) {
    var wage = Math.max(0, toNum(i.wage));
    var hours = Math.max(0, toNum(i.hours));
    var eligible = hours >= 15;
    var cappedHours = Math.min(hours, 40);
    var holidayHours = eligible ? (cappedHours / 40) * 8 : 0;
    var pay = holidayHours * wage;
    var monthly = pay * 365 / 7 / 12;
    var weeklyTotal = cappedHours * wage + pay;
    return {
      wage: wage, hours: hours, eligible: eligible, cappedHours: cappedHours,
      holidayHours: holidayHours, pay: pay, monthly: monthly,
      weeklyTotal: weeklyTotal, baseHours: hours + holidayHours
    };
  }

  /* ---------- 8. 연차수당 ---------- */

  function calcAnnual(i) {
    var mode = i.mode === 'hourly' ? 'hourly' : 'monthly';
    var wage = Math.max(0, toNum(i.wage));
    var hours = Math.max(0, toNum(i.hours));
    var days = Math.max(0, toNum(i.days));
    var hourly = mode === 'hourly' ? wage : wage / 209;
    var daily = hourly * hours;
    var valid = wage > 0 && hours > 0 && days > 0;
    return { mode: mode, wage: wage, hours: hours, days: days, hourly: hourly, daily: daily, amount: daily * days, valid: valid };
  }

  /* ---------- 9. 전월세 전환 ---------- */

  function calcRent(i) {
    var dir = i.dir === 'r2d' ? 'r2d' : 'd2r';
    var rate = Math.max(0, toNum(i.rate));
    var valid = rate > 0;
    if (dir === 'r2d') {
      var base = Math.max(0, toNum(i.base));
      var monthlyIn = Math.max(0, toNum(i.monthly));
      var extra = valid ? monthlyIn * 12 / (rate / 100) : 0;
      return {
        dir: dir, rate: rate, valid: valid, base: base, monthlyIn: monthlyIn,
        extra: extra, deposit: base + extra, yearly: monthlyIn * 12
      };
    }
    var from = Math.max(0, toNum(i.dFrom));
    var to = Math.max(0, toNum(i.dTo));
    var converted = Math.max(0, from - to);
    var monthly = valid ? converted * (rate / 100) / 12 : 0;
    return {
      dir: dir, rate: rate, valid: valid, from: from, to: to,
      converted: converted, monthly: monthly, yearly: monthly * 12
    };
  }

  /* ---------- DOM ---------- */

  function $(id) { return document.getElementById(id); }
  function val(id) { var el = $(id); return el ? el.value : ''; }
  function optVal(id) { var el = $(id); if (!el) return null; var s = String(el.value).trim(); return s === '' ? null : s; }
  function selVal(id) { var el = $(id); return el ? el.value : ''; }
  function setText(id, text) { var el = $(id); if (el) el.textContent = text; }
  function setTone(id, tone) {
    var el = $(id);
    if (!el) return;
    el.classList.remove('is-up', 'is-down', 'is-good', 'is-sm');
    if (tone) el.classList.add(tone);
  }

  function updateStock() {
    var r = calcStock({
      avg: val('stockAvg'), qty: val('stockQty'),
      addPrice: val('stockAddPrice'), addQty: val('stockAddQty'),
      price: optVal('stockPrice'), fee: val('stockFee')
    });
    var hero = $('stockNewAvg');
    var delta = $('stockChange');
    var feeNote = $('stockFeeNote');
    var note = $('stockNote');
    var tileIds = ['stockTotalQty', 'stockTotalCost', 'stockEval', 'stockProfit', 'stockProfitPct', 'stockRecovery'];

    if (r.totalQty <= 0) {
      hero.textContent = '—';
      delta.textContent = '평단가와 수량을 입력하면 바로 계산됩니다';
      delta.className = 'result-delta';
      tileIds.forEach(function (id) { setText(id, '—'); setTone(id, ''); });
      feeNote.hidden = true;
      note.textContent = '현재 보유 평단가·수량과 추가 매수 단가·수량을 입력하세요.';
      return;
    }

    hero.textContent = fmtWon(r.newAvg);
    delta.textContent = fmtSignedWon(r.change) + ' (' + fmtSignedPct(r.changePct) + ')';
    delta.className = 'result-delta' + (r.change < 0 ? ' is-down' : (r.change > 0 ? ' is-up' : ''));

    setText('stockTotalQty', fmtNum(r.totalQty, 2) + '주');
    setText('stockTotalCost', fmtWon(r.totalCost));
    setTone('stockTotalQty', '');
    setTone('stockTotalCost', '');

    if (r.fee > 0 && r.addCost > 0) {
      feeNote.hidden = false;
      feeNote.textContent = '추가 매수금액 ' + fmtWon(r.addCost) + '에 수수료·세율 ' + fmtNum(r.fee, 4) + '% (' + fmtWon(r.feeAmount) + ')를 반영했습니다.';
    } else {
      feeNote.hidden = true;
    }

    if (r.hasPrice) {
      setText('stockEval', fmtWon(r.evalAmount));
      setTone('stockEval', '');
      setText('stockProfit', fmtSignedWon(r.profit));
      setTone('stockProfit', r.profit > 0 ? 'is-up' : (r.profit < 0 ? 'is-down' : ''));
      setText('stockProfitPct', fmtSignedPct(r.profitPct));
      setTone('stockProfitPct', r.profit > 0 ? 'is-up' : (r.profit < 0 ? 'is-down' : ''));
      if (r.recoveryPct > 0) {
        setText('stockRecovery', '+' + fmtNum(r.recoveryPct, 2) + '%');
        setTone('stockRecovery', '');
      } else {
        setText('stockRecovery', '이미 본전 이상');
        setTone('stockRecovery', 'is-good');
      }
      note.textContent = '본전가 = 새 평단가 ' + fmtWon(r.newAvg) + ' · 현재가 ' + fmtWon(r.price) + ' 기준입니다.';
    } else {
      setText('stockEval', '—'); setTone('stockEval', '');
      setText('stockProfit', '—'); setTone('stockProfit', '');
      setText('stockProfitPct', '—'); setTone('stockProfitPct', '');
      setText('stockRecovery', '—'); setTone('stockRecovery', '');
      note.textContent = '현재가를 입력하면 평가금액·평가손익·수익률·본전 회복 필요 상승률을 계산합니다.';
    }
  }

  function updateUnit() {
    var r = calcUnit(
      { price: val('unitAPrice'), amount: val('unitAAmount'), unit: selVal('unitAUnit'), bundle: val('unitABundle') },
      { price: val('unitBPrice'), amount: val('unitBAmount'), unit: selVal('unitBUnit'), bundle: val('unitBBundle') }
    );
    var A = r.a;
    var B = r.b;

    setText('unitALabel', '상품 A · ' + A.perLabel + '당');
    setText('unitBLabel', '상품 B · ' + B.perLabel + '당');
    setText('unitAResult', A.perPrice === null ? '—' : fmtWon(A.perPrice));
    setText('unitBResult', B.perPrice === null ? '—' : fmtWon(B.perPrice));
    setText('unitATotal', A.totalBase > 0 ? '총 ' + fmtNum(A.totalBase, 2) + A.baseSuffix : '총량을 입력하세요');
    setText('unitBTotal', B.totalBase > 0 ? '총 ' + fmtNum(B.totalBase, 2) + B.baseSuffix : '총량을 입력하세요');

    var winner = $('unitWinner');
    var delta = $('unitDelta');
    var note = $('unitNote');
    winner.className = 'result-big';
    delta.className = 'result-delta';

    if (A.perPrice === null || B.perPrice === null) {
      winner.textContent = '가격과 용량을 입력하세요';
      winner.classList.add('is-plain');
      delta.textContent = '두 상품의 가격·용량을 모두 입력하면 더 싼 쪽을 알려드려요.';
      note.textContent = '단가는 소수 둘째 자리까지 반올림합니다.';
      return;
    }

    if (!r.comparable) {
      winner.textContent = '단위를 맞춰 비교해 주세요';
      winner.classList.add('is-plain');
      delta.textContent = '상품 A는 ' + A.perLabel + ' 기준, 상품 B는 ' + B.perLabel + ' 기준이라 종류가 달라 비교할 수 없어요.';
      note.textContent = 'g·kg은 무게, ml·L은 부피, 개는 개수, 매는 장수, m는 길이끼리만 비교할 수 있습니다.';
      return;
    }

    if (r.winner === 'tie') {
      winner.textContent = '두 상품 단가가 같아요';
      delta.textContent = r.perLabel + '당 ' + fmtWon(A.perPrice) + '으로 동일합니다.';
    } else {
      var name = r.winner === 'a' ? 'A' : 'B';
      winner.textContent = '상품 ' + name + '가 더 싸요';
      delta.textContent = r.perLabel + '당 ' + fmtWon(r.diff) + ' 저렴 · ' + fmtNum(r.diffPct, 1) + '% 절약';
      delta.className = 'result-delta is-good';
    }
    note.textContent = '상품 A 총 ' + fmtNum(A.totalBase, 2) + A.baseSuffix + ' / 상품 B 총 ' + fmtNum(B.totalBase, 2) + B.baseSuffix + ' 기준 · 단가는 소수 둘째 자리까지 반올림합니다.';
  }

  function minusWon(v) {
    var n = Math.round(v);
    return n > 0 ? '−' + fmtNum(n, 0) + '원' : '0원';
  }

  function plusWon(v) {
    var n = Math.round(v);
    return n > 0 ? '+' + fmtNum(n, 0) + '원' : '0원';
  }

  function updateDiscount() {
    var r = calcDiscount({
      price: val('discPrice'), baseRate: val('discBase'), coupon: val('discCoupon'),
      cardRate: val('discCard'), shipping: val('discShip'), points: val('discPoints')
    });
    setText('discBdPrice', fmtWonInt(r.price));

    if (r.price <= 0) {
      setText('discFinal', '—');
      setText('discEffectiveBadge', '정가를 입력하면 바로 계산됩니다');
      setText('discEffective', '—');
      setText('discSaved', '—');
      setText('discSavedPct', '—');
      setText('discPointsOut', '—');
      setText('discBdBaseLabel', '기본 할인 (' + fmtNum(r.baseRate, 2) + '%)');
      setText('discBdBase', '0원');
      setText('discBdCoupon', '0원');
      setText('discBdCardLabel', '추가 카드할인 (' + fmtNum(r.cardRate, 2) + '%)');
      setText('discBdCard', '0원');
      setText('discBdShip', '0원');
      setText('discBdFinal', '—');
      return;
    }

    setText('discFinal', fmtWonInt(r.finalPay));
    setText('discEffectiveBadge', '체감 실구매가 ' + fmtWonInt(r.effective) + ' (적립 포인트 반영)');
    setText('discEffective', fmtWonInt(r.effective));
    setText('discSaved', fmtWonInt(r.saved));
    setText('discSavedPct', fmtNum(r.savedPct, 2) + '%');
    setText('discPointsOut', fmtWonInt(r.points));

    setText('discBdBaseLabel', '기본 할인 (' + fmtNum(r.baseRate, 2) + '%)');
    setText('discBdBase', minusWon(r.baseOff));
    setText('discBdCoupon', minusWon(r.couponOff));
    setText('discBdCardLabel', '추가 카드할인 (' + fmtNum(r.cardRate, 2) + '%)');
    setText('discBdCard', minusWon(r.cardOff));
    setText('discBdShip', plusWon(r.shipping));
    setText('discBdFinal', fmtWonInt(r.finalPay));
  }

  function applyInterestModeUi(mode) {
    var hidden = $('intMode');
    if (hidden) hidden.value = mode;
    document.querySelectorAll('.seg-btn[data-int-mode]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-int-mode') === mode ? 'true' : 'false');
    });
    var method = $('intMethod');
    if (method) {
      var comp = method.querySelector('option[value="compound"]');
      if (mode === 'savings') {
        method.value = 'simple';
        if (comp) comp.disabled = true;
        method.title = '정액적금은 단리만 적용됩니다';
      } else {
        if (comp) comp.disabled = false;
        method.title = '';
      }
    }
    setText('intPrincipalLabel', mode === 'savings' ? '월 납입액' : '원금');
    var principalEl = $('intPrincipal');
    if (principalEl) principalEl.placeholder = mode === 'savings' ? '예: 500000' : '예: 10000000';
  }

  function setInterestMode(mode, opts) {
    mode = mode === 'savings' ? 'savings' : 'deposit';
    var hidden = $('intMode');
    var prev = hidden ? hidden.value : 'deposit';
    if (prev !== mode && !(opts && opts.keepPrincipal)) {
      var principalEl = $('intPrincipal');
      var cur = principalEl.value.trim();
      var prevDefault = INTEREST_PRINCIPAL_DEFAULT[prev === 'savings' ? 'savings' : 'deposit'];
      if (cur === '' || cur === prevDefault) {
        principalEl.value = INTEREST_PRINCIPAL_DEFAULT[mode];
      }
    }
    applyInterestModeUi(mode);
    updateInterest();
  }

  function updateInterest() {
    var taxSel = $('intTax');
    var mode = val('intMode') === 'savings' ? 'savings' : 'deposit';
    var r = calcInterest({
      mode: mode, principal: val('intPrincipal'), rate: val('intRate'), months: val('intMonths'),
      method: selVal('intMethod'), taxRate: taxSel ? taxSel.value : '15.4'
    });
    var taxLabel = (taxSel && TAX_LABELS[taxSel.value]) ? TAX_LABELS[taxSel.value] : ('세율 ' + fmtNum(r.taxRate, 2) + '%');

    if (r.principal <= 0 || r.months <= 0) {
      setText('intMaturity', '—');
      setText('intHeroSub', (mode === 'savings' ? '월 납입액과 기간' : '원금과 기간') + '을 입력하면 바로 계산됩니다');
      ['intPrincipalTotal', 'intPretax', 'intTaxAmt', 'intNet'].forEach(function (id) { setText(id, '—'); });
      setText('intNote', '값을 입력하면 세전 이자·이자소득세·세후 이자·만기 수령액을 계산합니다.');
      return;
    }

    setText('intMaturity', fmtWonInt(r.maturity));
    setText('intHeroSub', taxLabel + ' 반영 · 세후 이자 ' + fmtWonInt(r.net));
    setText('intPrincipalTotal', fmtWonInt(r.principalTotal));
    setText('intPretax', fmtWonInt(r.pretax));
    setText('intTaxAmt', fmtWonInt(r.tax));
    setText('intNet', fmtWonInt(r.net));

    var note;
    if (mode === 'savings') {
      note = '정액적금은 매월 초 납입·단리 표준 공식(월 납입액 × 연이율 ÷ 12 × n(n+1) ÷ 2) 기준입니다. 실제 은행 이자는 우대금리·과세 방식에 따라 달라질 수 있어요.';
    } else if (r.method === 'compound') {
      note = '월복리는 매월 이자를 원금에 더해 다음 달 이자를 계산합니다. 실제 은행 이자는 원 단위 절사·우대금리·과세 방식에 따라 달라질 수 있어요.';
    } else {
      note = '단리는 원금에 기간 전체 이자율을 곱하는 방식입니다. 실제 은행 이자는 원 단위 절사·우대금리·과세 방식에 따라 달라질 수 있어요.';
    }
    setText('intNote', note);
  }

  /* ---------- 5~9. 신규 계산기 업데이트 ---------- */

  function applyJobYearUi(year) {
    year = year === '2027' ? '2027' : '2026';
    var hidden = $('jobYear');
    if (hidden) hidden.value = year;
    document.querySelectorAll('.seg-btn[data-job-year]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-job-year') === year ? 'true' : 'false');
    });
  }

  function updateSeverance() {
    var r = calcSeverance({ wage: val('sevWage'), days3: val('sevDays3'), tenure: val('sevTenure') });
    var tileIds = ['sevDaily', 'sevThirty', 'sevWageOut', 'sevDays3Out', 'sevTenureOut', 'sevYears'];
    if (!r.valid) {
      setText('sevResult', '—');
      setText('sevSub', '3개월 임금총액과 재직일수를 입력하면 바로 계산됩니다');
      tileIds.forEach(function (id) { setText(id, '—'); });
      setText('sevNote', '퇴직금 = 1일 평균임금 × 30일 × 재직일수 ÷ 365. 지급 조건은 계속근로 1년 이상, 4주 평균 주 15시간 이상입니다.');
      return;
    }
    setText('sevDaily', fmtWon(r.dailyAvg));
    setText('sevThirty', fmtWon(r.thirty));
    setText('sevWageOut', fmtWon(r.wage3));
    setText('sevDays3Out', fmtNum(r.days3, 0) + '일');
    setText('sevTenureOut', fmtNum(r.tenure, 0) + '일');
    setText('sevYears', fmtNum(r.years, 2) + '년');
    if (!r.eligible) {
      setText('sevResult', '0원');
      setText('sevSub', '재직 365일(1년) 미만 — 법정 퇴직금 지급 대상이 아니에요');
      setText('sevNote', '퇴직금은 계속근로 1년 이상, 4주 평균 1주 15시간 이상 근로자에게 지급됩니다(근로자퇴직급여 보장법 제4조·제8조).');
      return;
    }
    setText('sevResult', fmtWonInt(r.amount));
    setText('sevSub', '1일 평균임금 ' + fmtWon(r.dailyAvg) + ' × 30일 × ' + fmtNum(r.years, 2) + '년');
    setText('sevNote', '1일 평균임금 = 퇴직 전 3개월 임금총액 ' + fmtWon(r.wage3) + ' ÷ ' + fmtNum(r.days3, 0) + '일 · 세전 기준 추정치입니다.');
  }

  function updateJobseek() {
    var year = val('jobYear') === '2027' ? '2027' : '2026';
    var r = calcJobseek({
      year: year, wage: val('jobWage'), days3: val('jobDays3'), hours: val('jobHours'),
      tenure: selVal('jobTenure'), age: selVal('jobAge')
    });
    var tileIds = ['jobDaily', 'jobBase', 'jobSixty', 'jobUpper', 'jobLower', 'jobDays'];
    if (!r.valid) {
      setText('jobTotal', '—');
      setText('jobSub', '퇴직 전 3개월 임금총액과 근로시간을 입력하면 바로 계산됩니다');
      tileIds.forEach(function (id) { setText(id, '—'); });
      setText('jobNote', '1일 구직급여 = max(하한액, min(기초일액 × 60%, 상한액)) · 실업 신고 후 7일은 대기기간으로 지급하지 않아요.');
      return;
    }
    var bandLabel = r.band === 'lower' ? '하한액 적용' : (r.band === 'upper' ? '상한액 적용' : '평균임금 60% 적용');
    setText('jobTotal', fmtWonInt(r.total));
    setText('jobSub', '1일 ' + fmtWonInt(r.daily) + ' × ' + r.days + '일 · ' + bandLabel + ' · ' + JOBSEEK_AGE_LABEL[r.ageKey] + ' · ' + JOBSEEK_TENURE_LABEL[r.tenureKey]);
    setText('jobDaily', fmtWonInt(r.daily));
    setText('jobBase', fmtWonInt(r.base));
    setText('jobSixty', fmtWonInt(r.sixty));
    setText('jobUpper', fmtWonInt(r.upper));
    setText('jobLower', fmtWonInt(r.lower));
    setText('jobDays', r.days + '일');
    var note;
    if (r.year === '2027') {
      note = '2027년 이직: 최저시급 10,700원 기준 하한액 ' + fmtWonInt(Math.floor(10700 * r.hours * 0.8 + 1e-9)) + '이 확정됐습니다. 상한액을 하한의 103%(약 70,568원)로 올리는 시행령 개정안은 2026.12.29 기준 공포 전이라 현행 시행령(상한 68,100원)으로 계산했어요 — 8시간 근무자는 하한 68,480원이 적용됩니다.';
    } else {
      note = '2026년 이직: 최저시급 10,320원 기준 하한 ' + fmtWonInt(Math.floor(10320 * r.hours * 0.8 + 1e-9)) + '(1일 ' + fmtNum(r.hours, 2) + '시간) · 상한 68,100원(기초일액 113,500원 × 60%)입니다. 실업 신고 후 7일은 대기기간으로 지급하지 않아요.';
    }
    if (r.hours !== 8) note += ' 하한액은 1일 소정근로시간에 비례합니다.';
    setText('jobNote', note);
  }

  function updateWeekly() {
    var r = calcWeekly({ wage: val('weeklyWage'), hours: val('weeklyHours') });
    var tileIds = ['weeklyHolidayHours', 'weeklyMonthly', 'weeklyTotal', 'weeklyHoursOut', 'weeklyWageOut', 'weeklyBaseHours'];
    if (r.wage <= 0 || r.hours <= 0) {
      setText('weeklyPay', '—');
      setText('weeklySub', '시급과 1주 소정근로시간을 입력하면 바로 계산됩니다');
      tileIds.forEach(function (id) { setText(id, '—'); });
      setText('weeklyNote', '주 15시간 이상 + 소정근로일 개근 시 주휴수당이 발생합니다(5인 미만 사업장도 적용).');
      return;
    }
    setText('weeklyHolidayHours', fmtNum(r.holidayHours, 2) + '시간');
    setText('weeklyMonthly', fmtWonInt(r.monthly));
    setText('weeklyTotal', fmtWonInt(r.weeklyTotal));
    setText('weeklyHoursOut', fmtNum(r.hours, 2) + '시간');
    setText('weeklyWageOut', fmtWon(r.wage));
    setText('weeklyBaseHours', fmtNum(r.baseHours, 2) + '시간');
    if (!r.eligible) {
      setText('weeklyPay', '0원');
      setText('weeklySub', '주 15시간 미만 — 주휴수당 지급 대상이 아니에요');
      setText('weeklyNote', '주휴수당은 4주 평균 1주 소정근로시간이 15시간 이상이고 소정근로일을 개근해야 발생합니다(근로기준법 제18조 제3항·제55조).');
      return;
    }
    setText('weeklyPay', fmtWon(r.pay));
    setText('weeklySub', '주휴시간 ' + fmtNum(r.holidayHours, 2) + '시간 × 시급 ' + fmtWon(r.wage) + ' · 월 환산 약 ' + fmtWonInt(r.monthly));
    var note = '주 15시간 이상 + 소정근로일 개근 시 지급됩니다(5인 미만 사업장도 적용). 월 환산은 평균 4.345주(365÷7÷12) 기준이에요.';
    if (r.hours > 40) note = '주 40시간을 넘는 시간은 연장수당이 제외되고 주휴시간은 최대 8시간(40시간 기준)으로 계산했습니다. ' + note;
    setText('weeklyNote', note);
  }

  function applyAnnualModeUi(mode) {
    mode = mode === 'hourly' ? 'hourly' : 'monthly';
    var hidden = $('annualMode');
    if (hidden) hidden.value = mode;
    document.querySelectorAll('.seg-btn[data-annual-mode]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-annual-mode') === mode ? 'true' : 'false');
    });
    setText('annualWageLabel', mode === 'hourly' ? '시급 (통상시급)' : '월 통상임금 (기본급 + 고정수당)');
    var el = $('annualWage');
    if (el) el.placeholder = mode === 'hourly' ? '예: 12000' : '예: 3000000';
  }

  function setAnnualMode(mode, opts) {
    mode = mode === 'hourly' ? 'hourly' : 'monthly';
    var hidden = $('annualMode');
    var prev = hidden ? hidden.value : 'monthly';
    if (prev !== mode && !(opts && opts.keepWage)) {
      var el = $('annualWage');
      var cur = el ? el.value.trim() : '';
      var prevDefault = ANNUAL_WAGE_DEFAULT[prev === 'hourly' ? 'hourly' : 'monthly'];
      if (el && (cur === '' || cur === prevDefault)) el.value = ANNUAL_WAGE_DEFAULT[mode];
    }
    applyAnnualModeUi(mode);
    updateAnnual();
  }

  function updateAnnual() {
    var mode = val('annualMode') === 'hourly' ? 'hourly' : 'monthly';
    var r = calcAnnual({ mode: mode, wage: val('annualWage'), hours: val('annualHours'), days: val('annualDays') });
    var tileIds = ['annualHourly', 'annualDaily', 'annualDaysOut', 'annualHoursOut'];
    if (!r.valid) {
      setText('annualAmount', '—');
      setText('annualSub', '임금·소정근로시간·미사용 연차일수를 입력하면 바로 계산됩니다');
      tileIds.forEach(function (id) { setText(id, '—'); });
      setText('annualNote', '연차수당 = 통상시급 × 1일 소정근로시간 × 미사용 연차일수.');
      return;
    }
    setText('annualHourly', fmtWon(r.hourly));
    setText('annualDaily', fmtWon(r.daily));
    setText('annualDaysOut', fmtNum(r.days, 2) + '일');
    setText('annualHoursOut', fmtNum(r.hours, 2) + '시간');
    setText('annualAmount', fmtWonInt(r.amount));
    setText('annualSub', '1일 통상임금 ' + fmtWonInt(r.daily) + ' × ' + fmtNum(r.days, 2) + '일 · 통상시급 ' + fmtWonInt(r.hourly));
    setText('annualNote', mode === 'hourly'
      ? '시급제는 입력한 시급이 통상시급입니다. 1일 통상임금 = 시급 × 1일 소정근로시간.'
      : '월급제는 월 통상임금 ÷ 209시간(주 40시간 기준)으로 통상시급을 구합니다. 통상임금은 기본급과 정기적·일률적으로 지급되는 고정수당을 말해요.');
  }

  function applyRentDirUi(dir) {
    dir = dir === 'r2d' ? 'r2d' : 'd2r';
    var hidden = $('rentDir');
    if (hidden) hidden.value = dir;
    document.querySelectorAll('.seg-btn[data-rent-dir]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-rent-dir') === dir ? 'true' : 'false');
    });
    var d2rFields = $('rentD2rFields');
    var r2dFields = $('rentR2dFields');
    if (d2rFields) d2rFields.hidden = dir !== 'd2r';
    if (r2dFields) r2dFields.hidden = dir !== 'r2d';
    setText('rentHeroLabel', dir === 'r2d' ? '월세 → 전세 환산 보증금' : '보증금 → 월세 전환 시 월세');
  }

  function updateRent() {
    var dir = val('rentDir') === 'r2d' ? 'r2d' : 'd2r';
    var r = calcRent({
      dir: dir, rate: val('rentRate'),
      dFrom: val('rentDFrom'), dTo: val('rentDTo'), base: val('rentBase'), monthly: val('rentMonthly')
    });
    var sub = $('rentSub');
    if (sub) sub.className = 'result-delta';
    if (!r.valid) {
      setText('rentResult', '—');
      setText('rentSub', '전환율을 0보다 크게 입력하면 바로 계산됩니다');
      ['rentT1', 'rentT2', 'rentT3', 'rentT4'].forEach(function (id) { setText(id, '—'); });
      setText('rentNote', '연 전환율을 입력하세요. 2026.11.26 기준 법정 상한은 연 ' + RENT_CAP + '%입니다.');
      return;
    }
    setText('rentT3', '연 ' + fmtNum(r.rate, 2) + '%');
    if (dir === 'r2d') {
      setText('rentResult', fmtWonInt(r.deposit));
      setText('rentSub', '기존 보증금 ' + fmtWonInt(r.base) + ' + 월세 ' + fmtWonInt(r.monthlyIn) + '의 환산 ' + fmtWonInt(r.extra));
      setText('rentT1Label', '추가로 올라가는 보증금');
      setText('rentT1', fmtWonInt(r.extra));
      setText('rentT2', fmtWonInt(r.yearly));
      setText('rentT4Label', '기존 보증금');
      setText('rentT4', fmtWonInt(r.base));
    } else {
      setText('rentResult', fmtWonInt(r.monthly));
      setText('rentSub', '보증금 ' + fmtWonInt(r.converted) + ' 전환 · 연 ' + fmtNum(r.rate, 2) + '% 적용 · 연간 ' + fmtWonInt(r.yearly));
      setText('rentT1Label', '월세로 전환되는 보증금');
      setText('rentT1', fmtWonInt(r.converted));
      setText('rentT2', fmtWonInt(r.yearly));
      setText('rentT4Label', '남는 보증금');
      setText('rentT4', fmtWonInt(r.to));
    }
    if (r.rate > RENT_CAP + 1e-9) {
      setText('rentNote', '입력한 전환율 연 ' + fmtNum(r.rate, 2) + '%는 2026.11.26 기준 법정 상한 ' + RENT_CAP + '%(한국은행 기준금리 3.25% + 2.0%p)를 넘습니다. 상한을 초과하는 월세는 효력이 없어요(주택임대차보호법 제7조의2).');
      if (sub) sub.className = 'result-delta is-up';
    } else {
      setText('rentNote', '2026.11.26 기준 한국은행 기준금리 3.25% + 2.0%p = 법정 전환율 상한 연 ' + RENT_CAP + '%입니다. 은행 대출금리 기준 비율(연 10%)과 비교해 낮은 쪽을 적용해요.');
    }
  }

  /* ---------- 탭·해시 라우팅 ---------- */

  var currentTool = 'stock';

  function update(tool) {
    if (tool === 'stock') updateStock();
    else if (tool === 'unit') updateUnit();
    else if (tool === 'discount') updateDiscount();
    else if (tool === 'interest') updateInterest();
    else if (tool === 'severance') updateSeverance();
    else if (tool === 'jobseek') updateJobseek();
    else if (tool === 'weekly') updateWeekly();
    else if (tool === 'annual') updateAnnual();
    else if (tool === 'rent') updateRent();
  }

  function updateAll() {
    updateStock();
    updateUnit();
    updateDiscount();
    updateInterest();
    updateSeverance();
    updateJobseek();
    updateWeekly();
    updateAnnual();
    updateRent();
  }

  function activateTool(tool, opts) {
    if (TOOLS.indexOf(tool) === -1) tool = 'stock';
    TOOLS.forEach(function (t) {
      var tab = $('tab-' + t);
      var panel = $('panel-' + t);
      var on = t === tool;
      if (tab) {
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.tabIndex = on ? 0 : -1;
      }
      if (panel) panel.hidden = !on;
    });
    currentTool = tool;
    if (opts && opts.updateHash) {
      try { history.replaceState(null, '', '#' + tool); } catch (e) { /* ignore */ }
    }
    update(tool);
  }

  /* ---------- 예시·초기화·링크 복사 ---------- */

  function fillDefaults(tool) {
    var panel = $('panel-' + tool);
    var defs = DEFAULTS[tool];
    if (!panel) return;
    panel.querySelectorAll('[data-share]').forEach(function (el) {
      var key = el.getAttribute('data-share');
      if (key in defs) el.value = defs[key];
    });
    if (tool === 'interest') applyInterestModeUi('deposit');
    if (tool === 'annual') applyAnnualModeUi(val('annualMode'));
    if (tool === 'jobseek') applyJobYearUi(val('jobYear'));
    if (tool === 'rent') applyRentDirUi(val('rentDir'));
    update(tool);
  }

  function clearTool(tool) {
    var panel = $('panel-' + tool);
    var defs = DEFAULTS[tool];
    if (!panel) return;
    panel.querySelectorAll('[data-share]').forEach(function (el) {
      var key = el.getAttribute('data-share');
      if (el.tagName === 'SELECT' || el.type === 'hidden') {
        if (key in defs) el.value = defs[key];
      } else {
        el.value = '';
      }
    });
    if (tool === 'interest') applyInterestModeUi(val('intMode') === 'savings' ? 'savings' : 'deposit');
    if (tool === 'annual') applyAnnualModeUi(val('annualMode'));
    if (tool === 'jobseek') applyJobYearUi(val('jobYear'));
    if (tool === 'rent') applyRentDirUi(val('rentDir'));
    update(tool);
  }

  function buildShareUrl(tool) {
    var params = new URLSearchParams();
    params.set('t', tool);
    var panel = $('panel-' + tool);
    if (panel) {
      panel.querySelectorAll('[data-share]').forEach(function (el) {
        params.set(el.getAttribute('data-share'), el.value);
      });
    }
    return location.origin + location.pathname + '?' + params.toString() + '#' + tool;
  }

  var toastTimer = null;
  function showToast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function copyShare(tool) {
    var url = buildShareUrl(tool);
    function done(ok) {
      showToast(ok ? '링크를 복사했어요. 붙여넣으면 같은 계산이 열려요.' : '복사가 막혀 있어요. 주소창의 링크를 복사해 주세요.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { done(true); }, function () { done(fallbackCopy(url)); });
    } else {
      done(fallbackCopy(url));
    }
  }

  /* ---------- 쿼리 파라미터 복원 ---------- */

  function applyQueryParams() {
    var params;
    try { params = new URLSearchParams(location.search); } catch (e) { return null; }
    var t = params.get('t');
    // /bank/ 상품의 '이자 계산 →' 링크 지원: ?rate=15.00&type=saving|deposit (t 없이 와도 예·적금 이자 계산기로 바로 연결)
    if ((!t || TOOLS.indexOf(t) === -1) && (params.has('rate') || params.has('type'))) {
      t = 'interest';
      params.set('t', 'interest');
      var typeParam = String(params.get('type') || '').trim().toLowerCase();
      if (!params.has('mode')) {
        if (typeParam === 'saving' || typeParam === 'savings' || typeParam === '적금') params.set('mode', 'savings');
        else if (typeParam) params.set('mode', 'deposit');
      }
    }
    if (!t || TOOLS.indexOf(t) === -1) return null;
    var panel = $('panel-' + t);
    if (!panel) return null;
    panel.querySelectorAll('[data-share]').forEach(function (el) {
      var key = el.getAttribute('data-share');
      if (!params.has(key)) return;
      var v = params.get(key);
      if (el.tagName === 'SELECT') {
        var ok = Array.prototype.some.call(el.options, function (o) { return o.value === v; });
        if (ok) el.value = v;
      } else {
        el.value = v;
      }
    });
    // 적금 모드로 바로 열면 월 납입액 기본값(50만원)으로 맞춰 준다(원금 값을 따로 넘긴 경우는 그대로).
    if (t === 'interest' && val('intMode') === 'savings' && !params.has('principal')) {
      var principalSav = $('intPrincipal');
      if (principalSav) principalSav.value = INTEREST_PRINCIPAL_DEFAULT.savings;
    }
    if (t === 'interest') {
      applyInterestModeUi(val('intMode') === 'savings' ? 'savings' : 'deposit');
    }
    if (t === 'annual') applyAnnualModeUi(val('annualMode'));
    if (t === 'jobseek') applyJobYearUi(val('jobYear'));
    if (t === 'rent') applyRentDirUi(val('rentDir'));
    return t;
  }

  /* ---------- 초기화·이벤트 ---------- */

  function init() {
    var toolFromQuery = applyQueryParams();
    var hash = (location.hash || '').replace('#', '');
    var start = TOOLS.indexOf(hash) !== -1 ? hash : (toolFromQuery || 'stock');

    document.querySelectorAll('.calc-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        activateTool(tab.getAttribute('data-tool'), { updateHash: true });
      });
      tab.addEventListener('keydown', function (e) {
        var idx = TOOLS.indexOf(tab.getAttribute('data-tool'));
        var next = -1;
        if (e.key === 'ArrowRight') next = (idx + 1) % TOOLS.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + TOOLS.length) % TOOLS.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = TOOLS.length - 1;
        if (next >= 0) {
          e.preventDefault();
          activateTool(TOOLS[next], { updateHash: true });
          var focusEl = $('tab-' + TOOLS[next]);
          if (focusEl) focusEl.focus();
        }
      });
    });

    document.addEventListener('input', function (e) {
      var panel = e.target && e.target.closest ? e.target.closest('.calc-panel') : null;
      if (panel) update(panel.getAttribute('data-panel'));
    });
    document.addEventListener('change', function (e) {
      var panel = e.target && e.target.closest ? e.target.closest('.calc-panel') : null;
      if (panel) update(panel.getAttribute('data-panel'));
    });

    document.querySelectorAll('.stepper[data-target]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var input = $(btn.getAttribute('data-target'));
        if (!input) return;
        var step = toNum(btn.getAttribute('data-step'));
        var next = Math.max(0, toNum(input.value) + step);
        input.value = String(Math.round(next * 100) / 100);
        var panel = input.closest('.calc-panel');
        if (panel) update(panel.getAttribute('data-panel'));
      });
    });

    document.querySelectorAll('.stepper[data-months]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var input = $('intMonths');
        if (!input) return;
        input.value = btn.getAttribute('data-months');
        updateInterest();
      });
    });

    document.querySelectorAll('.seg-btn[data-int-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setInterestMode(btn.getAttribute('data-int-mode'));
      });
    });

    document.querySelectorAll('.seg-btn[data-annual-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setAnnualMode(btn.getAttribute('data-annual-mode'));
      });
    });
    document.querySelectorAll('.seg-btn[data-job-year]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyJobYearUi(btn.getAttribute('data-job-year'));
        updateJobseek();
      });
    });
    document.querySelectorAll('.seg-btn[data-rent-dir]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyRentDirUi(btn.getAttribute('data-rent-dir'));
        updateRent();
      });
    });

    document.querySelectorAll('[data-weekly-rate]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var input = $('weeklyWage');
        if (!input) return;
        input.value = btn.getAttribute('data-weekly-rate');
        updateWeekly();
      });
    });
    document.querySelectorAll('[data-weekly-hours]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var input = $('weeklyHours');
        if (!input) return;
        input.value = btn.getAttribute('data-weekly-hours');
        updateWeekly();
      });
    });
    document.querySelectorAll('[data-sev-years]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var input = $('sevTenure');
        if (!input) return;
        input.value = String(Math.round(toNum(btn.getAttribute('data-sev-years')) * 365));
        updateSeverance();
      });
    });
    document.querySelectorAll('[data-rent-rate]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var input = $('rentRate');
        if (!input) return;
        input.value = btn.getAttribute('data-rent-rate');
        updateRent();
      });
    });

    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
      if (!btn) return;
      var tool = btn.getAttribute('data-tool');
      var action = btn.getAttribute('data-action');
      if (!tool || TOOLS.indexOf(tool) === -1) return;
      if (action === 'example') fillDefaults(tool);
      else if (action === 'reset') clearTool(tool);
      else if (action === 'copy') copyShare(tool);
    });

    window.addEventListener('hashchange', function () {
      var h = (location.hash || '').replace('#', '');
      if (TOOLS.indexOf(h) !== -1) activateTool(h, { updateHash: false });
    });

    updateAll();
    activateTool(start, { updateHash: false });
  }

  window.CalcCore = {
    UNIT_INFO: UNIT_INFO,
    MIN_WAGE: MIN_WAGE,
    JOBSEEK: JOBSEEK,
    JOBSEEK_DAYS: JOBSEEK_DAYS,
    RENT_CAP: RENT_CAP,
    calcStock: calcStock,
    calcUnit: calcUnit,
    calcDiscount: calcDiscount,
    calcInterest: calcInterest,
    calcSeverance: calcSeverance,
    calcJobseek: calcJobseek,
    calcWeekly: calcWeekly,
    calcAnnual: calcAnnual,
    calcRent: calcRent
  };
  window.CalcApp = {
    activateTool: activateTool,
    updateAll: updateAll,
    buildShareUrl: buildShareUrl,
    get currentTool() { return currentTool; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
