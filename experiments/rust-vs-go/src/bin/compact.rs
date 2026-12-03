use pbrawl_rust_prototype::{rng_next, snapshot::Compact};
use std::{
    fs,
    hint::black_box,
    io::{self, Write},
    path::Path,
    time::Instant,
};

fn run(dir: &Path, level: u32) -> io::Result<()> {
    let rng = fs::read(dir.join("rng.bin"))?;
    assert_eq!(rng.len(), 100 * 256 * 8);
    for pair in rng.chunks_exact(8) {
        let seed = u32::from_le_bytes(pair[..4].try_into().unwrap());
        let expected = u32::from_le_bytes(pair[4..].try_into().unwrap());
        assert_eq!(rng_next(seed).1, expected);
    }

    for seats in [2, 4, 6, 8] {
        let data = fs::read(dir.join(format!("{seats}.bin")))?;
        let (mut rest, mut frames) = (&*data, Vec::new());
        while !rest.is_empty() {
            let len = u32::from_le_bytes(rest[..4].try_into().unwrap()) as usize;
            frames.push(&rest[4..4 + len]);
            rest = &rest[4 + len..];
        }
        let mut output = io::BufWriter::new(fs::File::create(
            dir.join(format!("{seats}.rust{level}.bin")),
        )?);
        let mut codec = Compact::new(flate2::Compression::new(level));
        let (mut before, mut after) = (0, 0);
        for &raw in &frames {
            let compact = codec.pack(raw);
            before += raw.len();
            after += compact.len();
            output.write_all(&(compact.len() as u32).to_le_bytes())?;
            output.write_all(&compact)?;
        }
        output.flush()?;
        let mut times = Vec::with_capacity(8 * frames.len());
        for _ in 0..8 {
            for &raw in &frames {
                let t = Instant::now();
                let result = black_box(codec.pack(black_box(raw)));
                times.push(t.elapsed().as_nanos());
                drop(result);
            }
        }
        times.sort_unstable();
        println!(
            "rust{level},{seats},{},{before},{after},{},{},{}",
            frames.len(),
            times[times.len() / 2],
            times[(times.len() * 95).div_ceil(100) - 1],
            times[(times.len() * 99).div_ceil(100) - 1]
        );
    }
    Ok(())
}

fn main() -> io::Result<()> {
    let dir = std::env::args_os()
        .nth(1)
        .expect("usage: compact <fixture-directory> [level]");
    let level = std::env::args()
        .nth(2)
        .unwrap_or_else(|| "1".into())
        .parse()
        .expect("compression level");
    assert!((1..=6).contains(&level), "supported experiment range: 1–6");
    run(Path::new(&dir), level)
}
