//! Experimental ports of isolated PBrawl components. Not used by production.
#![deny(unsafe_code)]
pub mod render;

/// Exact wrapping arithmetic of engine/internal/rng/rng.go.
#[must_use]
pub const fn rng_next(seed: u32) -> (u32, u32) {
    let state = seed.wrapping_add(0x6d2b79f5);
    let t = (state ^ (state >> 15)).wrapping_mul(state | 1);
    let t = t ^ t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
    (state, t ^ (t >> 14))
}

#[cfg(target_arch = "wasm32")]
#[allow(unsafe_code)] // Export names are unique; function contains no unsafe operations.
#[unsafe(no_mangle)]
pub extern "C" fn pb_rust_rng(seed: u32) -> u32 {
    rng_next(seed).1
}

pub const ACTIONS: [&str; 11] = [
    "left", "right", "jump", "down", "light", "heavy", "dash", "ult", "reload", "medium", "special",
];

/// Mirrors backend/internal/ws/binary_input.go; no allocations for parsing.
pub fn decode_input(bytes: &[u8]) -> Option<(u32, impl Iterator<Item = &'static str>)> {
    let [a, b, c, d, e, f]: [u8; 6] = bytes.try_into().ok()?;
    let seq = u32::from_le_bytes([a, b, c, d]);
    let mask = u16::from_le_bytes([e, f]);
    if seq > i32::MAX as u32 || (mask >> ACTIONS.len()) != 0 {
        return None;
    }
    Some((
        seq,
        ACTIONS
            .into_iter()
            .enumerate()
            .filter_map(move |(i, name)| (mask & (1 << i) != 0).then_some(name)),
    ))
}

#[cfg(not(target_arch = "wasm32"))]
pub mod snapshot {
    use flate2::{Compress, Compression, FlushCompress, Status};
    use std::borrow::Cow;

    pub struct Compact {
        deflate: Compress,
        xfl: u8,
    }

    impl Default for Compact {
        fn default() -> Self {
            Self::new(Compression::fast())
        }
    }

    impl Compact {
        pub fn new(level: Compression) -> Self {
            Self {
                deflate: Compress::new(level, false),
                xfl: if level.level() == 1 { 4 } else { 0 },
            }
        }

        /// A complete, independent GZIP member, or the original protobuf bytes.
        /// The browser must be able to drop frames and decode the very next one.
        pub fn pack<'a>(&mut self, frame: &'a [u8]) -> Cow<'a, [u8]> {
            if frame.len() < 2048 {
                return Cow::Borrowed(frame);
            }
            self.deflate.reset();
            // RFC 1952: deflate, no flags or timestamp, fast compression, OS unknown.
            let mut out = Vec::with_capacity((frame.len() / 4).max(1024));
            out.extend_from_slice(&[0x1f, 0x8b, 8, 0, 0, 0, 0, 0, self.xfl, 255]);
            loop {
                out.reserve(512);
                let consumed = self.deflate.total_in() as usize;
                let status =
                    self.deflate
                        .compress_vec(&frame[consumed..], &mut out, FlushCompress::Finish);
                match status {
                    Ok(Status::StreamEnd) if out.len() + 8 < frame.len() => {
                        out.extend_from_slice(&crc32fast::hash(frame).to_le_bytes());
                        out.extend_from_slice(&(frame.len() as u32).to_le_bytes());
                        return Cow::Owned(out);
                    }
                    Ok(Status::StreamEnd) | Err(_) => return Cow::Borrowed(frame),
                    _ if out.len() + 8 >= frame.len() => return Cow::Borrowed(frame),
                    _ => {
                        // Grow even when the compressor has not consumed all spare capacity.
                        let next = out.capacity().saturating_mul(2).min(frame.len());
                        if next <= out.capacity() {
                            return Cow::Borrowed(frame);
                        }
                        out.reserve_exact(next - out.len());
                    }
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_input_masks_and_boundaries() {
        for mask in 0..=u16::MAX {
            let [lo, hi] = mask.to_le_bytes();
            let frame = [255, 255, 255, 127, lo, hi];
            match decode_input(&frame) {
                Some((seq, actions)) => {
                    assert!(mask < 2048);
                    assert_eq!(seq, 0x7fff_ffff);
                    let actual: Vec<_> = actions.collect();
                    let expected: Vec<_> = ACTIONS
                        .iter()
                        .copied()
                        .enumerate()
                        .filter_map(|(i, action)| (mask & (1 << i) != 0).then_some(action))
                        .collect();
                    assert_eq!(actual, expected);
                }
                None => assert!(mask >= 2048),
            }
        }
        assert!(decode_input(&[0; 5]).is_none());
        assert!(decode_input(&[0; 7]).is_none());
        assert!(decode_input(&[0, 0, 0, 128, 0, 0]).is_none());
    }

    #[test]
    fn compression_threshold_and_original_fallback() {
        use std::borrow::Cow;
        let mut codec = snapshot::Compact::default();
        assert!(matches!(codec.pack(&[0; 2047]), Cow::Borrowed(_)));
        assert!(matches!(codec.pack(&[0; 2048]), Cow::Owned(_)));
        let mut seed = 101;
        let noise: Vec<u8> = (0..8192)
            .map(|_| {
                let (next, value) = rng_next(seed);
                seed = next;
                (value >> 24) as u8
            })
            .collect();
        assert!(matches!(codec.pack(&noise), Cow::Borrowed(_)));
    }
}
