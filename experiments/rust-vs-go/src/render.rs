//! Projection of Go fighter state to the existing 8×8 Pixi render buffer.

pub const SLOTS: usize = 8;
pub const STRIDE: usize = 8;

pub struct Fighter {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub vx: f64,
    pub pct: f64,
    pub vote: f64,
    pub face: i32,
    pub stocks: i32,
    pub dead: i32,
    pub stun: i32,
    pub dash_t: i32,
    pub attacking: bool,
    pub grounded: bool,
}

impl Fighter {
    pub fn row(&self) -> [f32; STRIDE] {
        if self.stocks <= 0 {
            return [0.0; STRIDE];
        }
        let pose = if self.stun > 0 {
            5.0
        } else if self.attacking {
            4.0
        } else if self.dash_t > 0 {
            3.0
        } else if !self.grounded {
            2.0
        } else if self.vx > 0.4 || self.vx < -0.4 {
            1.0
        } else {
            0.0
        };
        [
            if self.dead == 0 { 1.0 } else { 0.0 },
            (self.x + self.w / 2.0) as f32,
            (self.y + self.h) as f32,
            self.face as f32,
            pose,
            self.pct as f32,
            // Mirrors Go min/max, including the sign of a zero clamped from below.
            if self.vote.is_nan() {
                f32::NAN
            } else {
                (self.vote / 100.0).max(0.0).min(1.0) as f32 + 0.0
            },
            self.stocks as f32,
        ]
    }
}

pub struct Assist {
    pub ticks: i32,
    pub x: f64,
    pub y: f64,
    pub face: i32,
}

impl Assist {
    pub fn row(&self) -> Option<[f32; STRIDE]> {
        if self.ticks == 0 {
            return None;
        }
        Some([
            1.0,
            (self.x - 30.0 * f64::from(self.face)) as f32,
            (self.y + 56.0) as f32,
            self.face as f32,
            4.0,
            0.0,
            0.0,
            1.0,
        ])
    }
}

pub fn project(
    fighters: &[(usize, Fighter)],
    assists: Option<&[Assist; 2]>,
) -> [[f32; STRIDE]; SLOTS] {
    let mut out = [[0.0; STRIDE]; SLOTS];
    for (slot, fighter) in fighters {
        if let Some(row) = out.get_mut(*slot) {
            // A fighter with no stocks does not replace a previously written row.
            if fighter.stocks > 0 {
                *row = fighter.row();
            }
        }
    }
    if let Some(assists) = assists {
        for (seat, assist) in assists.iter().enumerate() {
            if let Some(row) = assist.row() {
                // Go only overwrites the named assist offsets.
                for i in [0, 1, 2, 3, 4, 7] {
                    out[2 + seat][i] = row[i];
                }
            }
        }
    }
    out
}

// Scalar exports keep this parity fixture free of dependencies and memory writes.
// They are for the test only, not a replacement for the production shared buffer.
#[cfg(target_arch = "wasm32")]
#[allow(unsafe_code, clippy::too_many_arguments)]
#[unsafe(no_mangle)]
pub extern "C" fn pb_render_fighter(
    i: u32,
    x: f64,
    y: f64,
    w: f64,
    h: f64,
    vx: f64,
    pct: f64,
    vote: f64,
    face: i32,
    stocks: i32,
    dead: i32,
    stun: i32,
    dash_t: i32,
    flags: i32,
) -> f32 {
    Fighter {
        x,
        y,
        w,
        h,
        vx,
        pct,
        vote,
        face,
        stocks,
        dead,
        stun,
        dash_t,
        attacking: flags & 1 != 0,
        grounded: flags & 2 != 0,
    }
    .row()
    .get(i as usize)
    .copied()
    .unwrap_or_default()
}

#[cfg(target_arch = "wasm32")]
#[allow(unsafe_code)]
#[unsafe(no_mangle)]
pub extern "C" fn pb_render_assist(i: u32, ticks: i32, x: f64, y: f64, face: i32) -> f32 {
    Assist { ticks, x, y, face }
        .row()
        .and_then(|r| r.get(i as usize).copied())
        .unwrap_or_default()
}
