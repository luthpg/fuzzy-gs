use std::alloc::{alloc as std_alloc, dealloc as std_dealloc, Layout};
use std::slice;

/// 疎通確認用の単純加算
#[no_mangle]
pub extern "C" fn add(a: i32, b: i32) -> i32 {
    a.wrapping_add(b)
}

#[no_mangle]
pub extern "C" fn alloc_u16(len: usize) -> *mut u16 {
    if len == 0 {
        return std::ptr::null_mut();
    }
    match Layout::array::<u16>(len) {
        Ok(l) => unsafe { std_alloc(l) as *mut u16 },
        Err(_) => std::ptr::null_mut(),
    }
}

#[no_mangle]
pub extern "C" fn dealloc_u16(ptr: *mut u16, len: usize) {
    if ptr.is_null() || len == 0 {
        return;
    }
    if let Ok(l) = Layout::array::<u16>(len) {
        unsafe { std_dealloc(ptr as *mut u8, l) };
    }
}

#[no_mangle]
pub extern "C" fn alloc_u32(len: usize) -> *mut u32 {
    if len == 0 {
        return std::ptr::null_mut();
    }
    match Layout::array::<u32>(len) {
        Ok(l) => unsafe { std_alloc(l) as *mut u32 },
        Err(_) => std::ptr::null_mut(),
    }
}

#[no_mangle]
pub extern "C" fn dealloc_u32(ptr: *mut u32, len: usize) {
    if ptr.is_null() || len == 0 {
        return;
    }
    if let Ok(l) = Layout::array::<u32>(len) {
        unsafe { std_dealloc(ptr as *mut u8, l) };
    }
}

/// UTF-16 コードユニット列に対するレーベンシュタイン距離（早期打ち切り対応）
fn levenshtein_bounded(
    a: &[u16],
    b: &[u16],
    max_dist: u32,
    prev: &mut Vec<u32>,
    curr: &mut Vec<u32>,
) -> u32 {
    let (short, long) = if a.len() <= b.len() { (a, b) } else { (b, a) };
    let n = short.len();
    let m = long.len();

    let len_diff = (m - n) as u32;
    if len_diff > max_dist {
        return max_dist.saturating_add(1);
    }
    if n == 0 {
        return m as u32;
    }

    prev.clear();
    prev.extend(0..=(n as u32));
    curr.resize(n + 1, 0);

    for (j, &b_ch) in long.iter().enumerate() {
        curr[0] = (j + 1) as u32;
        let mut row_min = curr[0];

        for (i, &a_ch) in short.iter().enumerate() {
            let cost = if a_ch == b_ch { 0 } else { 1 };
            let del = prev[i + 1] + 1;
            let ins = curr[i] + 1;
            let sub = prev[i] + cost;
            let cell = del.min(ins).min(sub);
            curr[i + 1] = cell;
            if cell < row_min {
                row_min = cell;
            }
        }

        if row_min > max_dist {
            return max_dist.saturating_add(1);
        }
        std::mem::swap(prev, curr);
    }

    prev[n]
}

/// UTF-16 コードユニット列に対する Jaro-Winkler 類似度 (0.0 ..= 1.0)
fn jaro_winkler_slice(
    a: &[u16],
    b: &[u16],
    a_matched: &mut Vec<bool>,
    b_matched: &mut Vec<bool>,
) -> f64 {
    let len_a = a.len();
    let len_b = b.len();

    if len_a == 0 && len_b == 0 {
        return 1.0;
    }
    if len_a == 0 || len_b == 0 {
        return 0.0;
    }
    if a == b {
        return 1.0;
    }

    let match_distance = (len_a.max(len_b) / 2).saturating_sub(1);

    a_matched.clear();
    a_matched.resize(len_a, false);
    b_matched.clear();
    b_matched.resize(len_b, false);

    let mut matches: usize = 0;
    for i in 0..len_a {
        let start = i.saturating_sub(match_distance);
        let end = (i + match_distance + 1).min(len_b);
        for j in start..end {
            if b_matched[j] || a[i] != b[j] {
                continue;
            }
            a_matched[i] = true;
            b_matched[j] = true;
            matches += 1;
            break;
        }
    }

    if matches == 0 {
        return 0.0;
    }

    let mut transpositions: usize = 0;
    let mut k: usize = 0;
    for i in 0..len_a {
        if !a_matched[i] {
            continue;
        }
        while !b_matched[k] {
            k += 1;
        }
        if a[i] != b[k] {
            transpositions += 1;
        }
        k += 1;
    }

    let m = matches as f64;
    let jaro = (m / (len_a as f64)
        + m / (len_b as f64)
        + (m - (transpositions as f64) / 2.0) / m)
        / 3.0;

    let mut prefix: usize = 0;
    let max_prefix = len_a.min(len_b).min(4);
    while prefix < max_prefix && a[prefix] == b[prefix] {
        prefix += 1;
    }

    jaro + (prefix as f64) * 0.1 * (1.0 - jaro)
}

/// UTF-16 コードユニット列に対する 2-gram (Bigram) Sørensen-Dice 係数 (0.0 ..= 1.0)
/// 語順の入れ替えや長い文字列（住所・商品名等）の部分一致に強い
fn fill_sorted_bigrams(s: &[u16], out: &mut Vec<u32>) {
    out.clear();
    if s.len() < 2 {
        return;
    }
    for i in 0..(s.len() - 1) {
        let pair = ((s[i] as u32) << 16) | (s[i + 1] as u32);
        out.push(pair);
    }
    out.sort_unstable();
}

fn bigram_dice_sorted(bg_a: &[u32], bg_b: &[u32]) -> f64 {
    let total = bg_a.len() + bg_b.len();
    if total == 0 {
        return 0.0;
    }

    let mut i = 0;
    let mut j = 0;
    let mut common = 0usize;

    while i < bg_a.len() && j < bg_b.len() {
        let va = bg_a[i];
        let vb = bg_b[j];
        if va == vb {
            common += 1;
            i += 1;
            j += 1;
        } else if va < vb {
            i += 1;
        } else {
            j += 1;
        }
    }

    (2.0 * (common as f64)) / (total as f64)
}

fn bigram_dice_slice(a: &[u16], b: &[u16], bg_a: &mut Vec<u32>, bg_b: &mut Vec<u32>) -> f64 {
    if a == b {
        return 1.0;
    }
    if a.len() < 2 || b.len() < 2 {
        return 0.0;
    }
    fill_sorted_bigrams(a, bg_a);
    fill_sorted_bigrams(b, bg_b);
    bigram_dice_sorted(bg_a, bg_b)
}

#[no_mangle]
pub extern "C" fn levenshtein(
    ptr_a: *const u16,
    len_a: usize,
    ptr_b: *const u16,
    len_b: usize,
) -> u32 {
    let a = if ptr_a.is_null() || len_a == 0 {
        &[]
    } else {
        unsafe { slice::from_raw_parts(ptr_a, len_a) }
    };
    let b = if ptr_b.is_null() || len_b == 0 {
        &[]
    } else {
        unsafe { slice::from_raw_parts(ptr_b, len_b) }
    };

    let mut prev = Vec::with_capacity(len_a.min(len_b) + 1);
    let mut curr = Vec::with_capacity(len_a.min(len_b) + 1);
    levenshtein_bounded(a, b, u32::MAX - 1, &mut prev, &mut curr)
}

#[no_mangle]
pub extern "C" fn jaro_winkler(
    ptr_a: *const u16,
    len_a: usize,
    ptr_b: *const u16,
    len_b: usize,
) -> f64 {
    let a = if ptr_a.is_null() || len_a == 0 {
        &[]
    } else {
        unsafe { slice::from_raw_parts(ptr_a, len_a) }
    };
    let b = if ptr_b.is_null() || len_b == 0 {
        &[]
    } else {
        unsafe { slice::from_raw_parts(ptr_b, len_b) }
    };

    let mut am = Vec::with_capacity(len_a);
    let mut bm = Vec::with_capacity(len_b);
    jaro_winkler_slice(a, b, &mut am, &mut bm)
}

#[no_mangle]
pub extern "C" fn bigram_dice(
    ptr_a: *const u16,
    len_a: usize,
    ptr_b: *const u16,
    len_b: usize,
) -> f64 {
    let a = if ptr_a.is_null() || len_a == 0 {
        &[]
    } else {
        unsafe { slice::from_raw_parts(ptr_a, len_a) }
    };
    let b = if ptr_b.is_null() || len_b == 0 {
        &[]
    } else {
        unsafe { slice::from_raw_parts(ptr_b, len_b) }
    };

    let mut bg_a = Vec::with_capacity(len_a);
    let mut bg_b = Vec::with_capacity(len_b);
    bigram_dice_slice(a, b, &mut bg_a, &mut bg_b)
}

#[no_mangle]
pub extern "C" fn count_similar_pairs(
    buf_ptr: *const u16,
    buf_len: usize,
    offsets_ptr: *const u32,
    lengths_ptr: *const u32,
    count: usize,
    max_dist: u32,
) -> u32 {
    if count < 2 || buf_ptr.is_null() || offsets_ptr.is_null() || lengths_ptr.is_null() {
        return 0;
    }

    let buf = unsafe { slice::from_raw_parts(buf_ptr, buf_len) };
    let offsets = unsafe { slice::from_raw_parts(offsets_ptr, count) };
    let lengths = unsafe { slice::from_raw_parts(lengths_ptr, count) };

    let mut prev = Vec::with_capacity(128);
    let mut curr = Vec::with_capacity(128);
    let mut matches: u32 = 0;

    for i in 0..count {
        let off_i = offsets[i] as usize;
        let len_i = lengths[i] as usize;
        if off_i + len_i > buf.len() {
            continue;
        }
        let s_i = &buf[off_i..off_i + len_i];

        for j in (i + 1)..count {
            let off_j = offsets[j] as usize;
            let len_j = lengths[j] as usize;
            if off_j + len_j > buf.len() {
                continue;
            }
            let s_j = &buf[off_j..off_j + len_j];
            if levenshtein_bounded(s_i, s_j, max_dist, &mut prev, &mut curr) <= max_dist {
                matches += 1;
            }
        }
    }

    matches
}

#[no_mangle]
pub extern "C" fn find_duplicate_pairs_levenshtein(
    buf_ptr: *const u16,
    buf_len: usize,
    offsets_ptr: *const u32,
    lengths_ptr: *const u32,
    count: usize,
    max_dist: u32,
    out_ptr: *mut u32,
    max_results: usize,
) -> u32 {
    if count < 2
        || max_results == 0
        || buf_ptr.is_null()
        || offsets_ptr.is_null()
        || lengths_ptr.is_null()
        || out_ptr.is_null()
    {
        return 0;
    }

    let buf = unsafe { slice::from_raw_parts(buf_ptr, buf_len) };
    let offsets = unsafe { slice::from_raw_parts(offsets_ptr, count) };
    let lengths = unsafe { slice::from_raw_parts(lengths_ptr, count) };
    let out = unsafe { slice::from_raw_parts_mut(out_ptr, max_results * 3) };

    let mut prev = Vec::with_capacity(128);
    let mut curr = Vec::with_capacity(128);
    let mut written: usize = 0;

    'outer: for i in 0..count {
        let off_i = offsets[i] as usize;
        let len_i = lengths[i] as usize;
        if off_i + len_i > buf.len() {
            continue;
        }
        let s_i = &buf[off_i..off_i + len_i];

        for j in (i + 1)..count {
            let off_j = offsets[j] as usize;
            let len_j = lengths[j] as usize;
            if off_j + len_j > buf.len() {
                continue;
            }
            let s_j = &buf[off_j..off_j + len_j];
            let dist = levenshtein_bounded(s_i, s_j, max_dist, &mut prev, &mut curr);
            if dist <= max_dist {
                let base = written * 3;
                out[base] = i as u32;
                out[base + 1] = j as u32;
                out[base + 2] = dist;
                written += 1;
                if written >= max_results {
                    break 'outer;
                }
            }
        }
    }

    written as u32
}

#[no_mangle]
pub extern "C" fn find_duplicate_pairs_jaro_winkler(
    buf_ptr: *const u16,
    buf_len: usize,
    offsets_ptr: *const u32,
    lengths_ptr: *const u32,
    count: usize,
    min_score_10000: u32,
    out_ptr: *mut u32,
    max_results: usize,
) -> u32 {
    if count < 2
        || max_results == 0
        || buf_ptr.is_null()
        || offsets_ptr.is_null()
        || lengths_ptr.is_null()
        || out_ptr.is_null()
    {
        return 0;
    }

    let buf = unsafe { slice::from_raw_parts(buf_ptr, buf_len) };
    let offsets = unsafe { slice::from_raw_parts(offsets_ptr, count) };
    let lengths = unsafe { slice::from_raw_parts(lengths_ptr, count) };
    let out = unsafe { slice::from_raw_parts_mut(out_ptr, max_results * 3) };

    let min_score = (min_score_10000 as f64) / 10000.0;
    let mut am = Vec::with_capacity(128);
    let mut bm = Vec::with_capacity(128);
    let mut written: usize = 0;

    'outer: for i in 0..count {
        let off_i = offsets[i] as usize;
        let len_i = lengths[i] as usize;
        if off_i + len_i > buf.len() {
            continue;
        }
        let s_i = &buf[off_i..off_i + len_i];

        for j in (i + 1)..count {
            let off_j = offsets[j] as usize;
            let len_j = lengths[j] as usize;
            if off_j + len_j > buf.len() {
                continue;
            }
            let s_j = &buf[off_j..off_j + len_j];
            let score = jaro_winkler_slice(s_i, s_j, &mut am, &mut bm);
            if score >= min_score {
                let base = written * 3;
                out[base] = i as u32;
                out[base + 1] = j as u32;
                out[base + 2] = (score * 10000.0).round() as u32;
                written += 1;
                if written >= max_results {
                    break 'outer;
                }
            }
        }
    }

    written as u32
}

/// 全ペア重複検出（2-gram Dice 係数）
/// 事前に全アイテムのソート済み bigram を生成してから比較することで O(N^2) ループを高速化
#[no_mangle]
pub extern "C" fn find_duplicate_pairs_bigram(
    buf_ptr: *const u16,
    buf_len: usize,
    offsets_ptr: *const u32,
    lengths_ptr: *const u32,
    count: usize,
    min_score_10000: u32,
    out_ptr: *mut u32,
    max_results: usize,
) -> u32 {
    if count < 2
        || max_results == 0
        || buf_ptr.is_null()
        || offsets_ptr.is_null()
        || lengths_ptr.is_null()
        || out_ptr.is_null()
    {
        return 0;
    }

    let buf = unsafe { slice::from_raw_parts(buf_ptr, buf_len) };
    let offsets = unsafe { slice::from_raw_parts(offsets_ptr, count) };
    let lengths = unsafe { slice::from_raw_parts(lengths_ptr, count) };
    let out = unsafe { slice::from_raw_parts_mut(out_ptr, max_results * 3) };

    let mut precomputed: Vec<Vec<u32>> = Vec::with_capacity(count);
    for i in 0..count {
        let off_i = offsets[i] as usize;
        let len_i = lengths[i] as usize;
        let mut bg = Vec::new();
        if off_i + len_i <= buf.len() {
            fill_sorted_bigrams(&buf[off_i..off_i + len_i], &mut bg);
        }
        precomputed.push(bg);
    }

    let min_score = (min_score_10000 as f64) / 10000.0;
    let mut written: usize = 0;

    'outer: for i in 0..count {
        let off_i = offsets[i] as usize;
        let len_i = lengths[i] as usize;
        if off_i + len_i > buf.len() {
            continue;
        }
        let s_i = &buf[off_i..off_i + len_i];
        let bg_i = &precomputed[i];

        for j in (i + 1)..count {
            let off_j = offsets[j] as usize;
            let len_j = lengths[j] as usize;
            if off_j + len_j > buf.len() {
                continue;
            }
            let s_j = &buf[off_j..off_j + len_j];
            let score = if s_i == s_j {
                1.0
            } else {
                bigram_dice_sorted(bg_i, &precomputed[j])
            };
            if score >= min_score {
                let base = written * 3;
                out[base] = i as u32;
                out[base + 1] = j as u32;
                out[base + 2] = (score * 10000.0).round() as u32;
                written += 1;
                if written >= max_results {
                    break 'outer;
                }
            }
        }
    }

    written as u32
}

/// 1対多 ファジー検索（クエリ vs 候補配列）
/// algorithm:
///   0 = levenshtein (threshold = max_dist)
///   1 = jaro_winkler (threshold = min_score_10000)
///   2 = bigram dice (threshold = min_score_10000)
#[no_mangle]
pub extern "C" fn search_candidates(
    query_ptr: *const u16,
    query_len: usize,
    buf_ptr: *const u16,
    buf_len: usize,
    offsets_ptr: *const u32,
    lengths_ptr: *const u32,
    count: usize,
    algorithm: u32,
    threshold: u32,
    out_ptr: *mut u32,
    max_results: usize,
) -> u32 {
    if count == 0
        || max_results == 0
        || buf_ptr.is_null()
        || offsets_ptr.is_null()
        || lengths_ptr.is_null()
        || out_ptr.is_null()
    {
        return 0;
    }

    let query = if query_ptr.is_null() || query_len == 0 {
        &[]
    } else {
        unsafe { slice::from_raw_parts(query_ptr, query_len) }
    };
    let buf = unsafe { slice::from_raw_parts(buf_ptr, buf_len) };
    let offsets = unsafe { slice::from_raw_parts(offsets_ptr, count) };
    let lengths = unsafe { slice::from_raw_parts(lengths_ptr, count) };
    let out = unsafe { slice::from_raw_parts_mut(out_ptr, max_results * 2) };

    let mut prev = Vec::with_capacity(128);
    let mut curr = Vec::with_capacity(128);
    let mut am = Vec::with_capacity(128);
    let mut bm = Vec::with_capacity(128);
    let mut bg_q = Vec::new();
    let mut bg_c = Vec::new();
    if algorithm == 2 {
        fill_sorted_bigrams(query, &mut bg_q);
    }

    let min_score = (threshold as f64) / 10000.0;
    let mut written: usize = 0;

    for i in 0..count {
        let off_i = offsets[i] as usize;
        let len_i = lengths[i] as usize;
        if off_i + len_i > buf.len() {
            continue;
        }
        let cand = &buf[off_i..off_i + len_i];

        if algorithm == 0 {
            let dist = levenshtein_bounded(query, cand, threshold, &mut prev, &mut curr);
            if dist <= threshold {
                let base = written * 2;
                out[base] = i as u32;
                out[base + 1] = dist;
                written += 1;
                if written >= max_results {
                    break;
                }
            }
        } else if algorithm == 1 {
            let score = jaro_winkler_slice(query, cand, &mut am, &mut bm);
            if score >= min_score {
                let base = written * 2;
                out[base] = i as u32;
                out[base + 1] = (score * 10000.0).round() as u32;
                written += 1;
                if written >= max_results {
                    break;
                }
            }
        } else {
            let score = if query == cand {
                1.0
            } else {
                fill_sorted_bigrams(cand, &mut bg_c);
                bigram_dice_sorted(&bg_q, &bg_c)
            };
            if score >= min_score {
                let base = written * 2;
                out[base] = i as u32;
                out[base + 1] = (score * 10000.0).round() as u32;
                written += 1;
                if written >= max_results {
                    break;
                }
            }
        }
    }

    written as u32
}
