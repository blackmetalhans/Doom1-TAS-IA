#include <emscripten.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>
#include "doomstat.h"
#include "d_player.h"
#include "d_main.h"
#include "g_game.h"
#include "p_local.h"
#include "i_video.h"
#include "v_video.h"
#include "w_wad.h"
#include "z_zone.h"
#include "r_local.h"
#include "st_stuff.h"
#include "hu_stuff.h"
#include "wi_stuff.h"
#include "f_finale.h"
#include "m_random.h"

extern void G_Ticker(void);
extern void R_ExecuteSetViewSize(void);
extern void R_SetViewSize(int blocks, int detail);
extern void ST_Start(void);
extern void HU_Start(void);
extern boolean setsizeneeded;
extern int screenblocks;
extern int detailLevel;
extern boolean singletics;
extern int ticdup;
extern ticcmd_t netcmds[MAXPLAYERS];
extern int prndindex;
extern int rndindex;

// ============================================================================
// BUFFER DE VIDEO ESTÁTICO ALINEADO A 64 BYTES (320x200 = 64,000 BYTES)
// ============================================================================
static pixel_t tas_static_video_buffer[SCREENWIDTH * SCREENHEIGHT] __attribute__((aligned(64)));
static uint8_t tas_static_rgba_buffer[SCREENWIDTH * SCREENHEIGHT * 4] __attribute__((aligned(64)));
static boolean tas_video_initialized = false;

pixel_t* tas_get_static_video_buffer(void) {
    return tas_static_video_buffer;
}

// ============================================================================
// FASE 8: GESTIÓN DE ESTADO, TELEMETRÍA Y TICCMD_T FFI (100% DETERMINISTA)
// ============================================================================

// CRÍTICO: G_Ticker() copia netcmds[i] -> players[i].cmd al inicio de cada tic.
EMSCRIPTEN_KEEPALIVE
void* get_ticcmd_pointer(void) {
    return (void*)&netcmds[consoleplayer];
}

// Helper directo para inyectar ticcmd con cuantización Vanilla LMP (shorttics)
EMSCRIPTEN_KEEPALIVE
void inject_tas_ticcmd(int forward, int side, int angleturn, int buttons, int use_shorttics) {
    ticcmd_t* cmd = &netcmds[consoleplayer];
    memset(cmd, 0, sizeof(ticcmd_t));
    cmd->forwardmove = (signed char)forward;
    cmd->sidemove    = (signed char)side;
    if (use_shorttics) {
        int8_t angle8 = (int8_t)((angleturn + 128) >> 8);
        cmd->angleturn = (short)(((int)angle8) << 8);
    } else {
        cmd->angleturn = (short)angleturn;
    }
    cmd->buttons = (byte)(buttons & 0xFF);
    players[consoleplayer].cmd = *cmd;
}

EMSCRIPTEN_KEEPALIVE
void run_single_tic(void) {
    singletics = true;
    ticdup = 1;
    G_Ticker();
}

EMSCRIPTEN_KEEPALIVE
void* get_player_mobj_pointer(void) {
    if (!playeringame[consoleplayer]) return NULL;
    return (void*)players[consoleplayer].mo;
}

EMSCRIPTEN_KEEPALIVE
void start_tas_map(void) {
    singletics = true;
    ticdup = 1;
    consoleplayer = 0;
    displayplayer = 0;
    playeringame[0] = true;
    G_InitNew(sk_medium, 1, 1);
    ST_Start();
    HU_Start();
}

EMSCRIPTEN_KEEPALIVE
void start_tas_episode_map(int skill, int episode, int map) {
    singletics = true;
    ticdup = 1;
    consoleplayer = 0;
    displayplayer = 0;
    playeringame[0] = true;
    G_InitNew((skill_t)skill, episode, map);
    ST_Start();
    HU_Start();
}

EMSCRIPTEN_KEEPALIVE
int get_gamestate(void) {
    return (int)gamestate;
}

EMSCRIPTEN_KEEPALIVE
int get_gameaction(void) {
    return (int)gameaction;
}

EMSCRIPTEN_KEEPALIVE
int get_gamemap(void) {
    return (int)gamemap;
}

EMSCRIPTEN_KEEPALIVE
int get_gameepisode(void) {
    return (int)gameepisode;
}

EMSCRIPTEN_KEEPALIVE
int get_leveltime(void) {
    return leveltime;
}

EMSCRIPTEN_KEEPALIVE
int get_prndindex(void) {
    return prndindex;
}

EMSCRIPTEN_KEEPALIVE
int get_rndindex(void) {
    return rndindex;
}

EMSCRIPTEN_KEEPALIVE
int get_player_keys_mask(void) {
    if (!playeringame[consoleplayer]) return 0;
    int mask = 0;
    for (int i = 0; i < NUMCARDS; i++) {
        if (players[consoleplayer].cards[i]) {
            mask |= (1 << i);
        }
    }
    return mask;
}

// ============================================================================
// FASE 9: VISUAL CANVAS BRIDGE (RENDERIZADO 3D + HUD + INTERMISSION SEGURO)
// ============================================================================

EMSCRIPTEN_KEEPALIVE
void* get_screen_buffer(void) {
    singletics = true;
    ticdup = 1;
    consoleplayer = 0;
    displayplayer = 0;

    if (I_VideoBuffer != tas_static_video_buffer) {
        I_VideoBuffer = tas_static_video_buffer;
    }

    V_RestoreBuffer();

    if (!tas_video_initialized || setsizeneeded || viewwidth != SCREENWIDTH || viewheight != (SCREENHEIGHT - ST_HEIGHT)) {
        screenblocks = 10;
        detailLevel = 0;
        R_SetViewSize(10, 0);
        R_ExecuteSetViewSize();
        tas_video_initialized = true;
    }

    if (gamestate == GS_LEVEL) {
        if (playeringame[consoleplayer] && players[consoleplayer].mo != NULL) {
            player_t* p = &players[consoleplayer];
            if (p->viewz == 0 && p->mo != NULL) {
                p->viewheight = VIEWHEIGHT;
                p->viewz = p->mo->z + VIEWHEIGHT;
            }
            R_RenderPlayerView(p);
            ST_Drawer(false, true);
            HU_Drawer();
        }
    } else if (gamestate == GS_INTERMISSION) {
        WI_Drawer();
    } else if (gamestate == GS_FINALE) {
        F_Drawer();
    } else if (gamestate == GS_DEMOSCREEN) {
        D_PageDrawer();
    }

    return (void*)tas_static_video_buffer;
}

EMSCRIPTEN_KEEPALIVE
void* get_screen_rgba_buffer(void) {
    uint8_t* indexed = (uint8_t*)get_screen_buffer();
    uint8_t* pal = (uint8_t*)W_CacheLumpName("PLAYPAL", PU_CACHE);
    for (int i = 0; i < SCREENWIDTH * SCREENHEIGHT; i++) {
        uint8_t idx = indexed[i];
        tas_static_rgba_buffer[i * 4 + 0] = pal[idx * 3 + 0];
        tas_static_rgba_buffer[i * 4 + 1] = pal[idx * 3 + 1];
        tas_static_rgba_buffer[i * 4 + 2] = pal[idx * 3 + 2];
        tas_static_rgba_buffer[i * 4 + 3] = 255;
    }
    return (void*)tas_static_rgba_buffer;
}

EMSCRIPTEN_KEEPALIVE
void* get_playpal_pointer(void) {
    return W_CacheLumpName("PLAYPAL", PU_CACHE);
}

// ============================================================================
// FASE 10: RAYCASTING LIDAR C->JS
// ============================================================================
static fixed_t raycast_fraction = FRACUNIT;

boolean PTR_LidarTraverse(intercept_t* in) {
    if (in->isaline) {
        line_t* li = in->d.line;
        if (!(li->flags & ML_TWOSIDED) || (li->flags & ML_BLOCKING)) {
            raycast_fraction = in->frac;
            return false;
        }
        if (li->frontsector && li->backsector) {
            fixed_t open_top = li->frontsector->ceilingheight < li->backsector->ceilingheight
                             ? li->frontsector->ceilingheight : li->backsector->ceilingheight;
            fixed_t open_bottom = li->frontsector->floorheight > li->backsector->floorheight
                                ? li->frontsector->floorheight : li->backsector->floorheight;
            if ((open_top - open_bottom) < (56 * FRACUNIT)) {
                raycast_fraction = in->frac;
                return false;
            }
        }
    }
    return true;
}

EMSCRIPTEN_KEEPALIVE
float get_ray_distance(float angle_offset_deg) {
    if (!playeringame[consoleplayer]) return 0.0f;
    mobj_t* mo = players[consoleplayer].mo;
    if (!mo) return 0.0f;

    angle_t angle_offset_bam = (angle_t)((angle_offset_deg / 360.0f) * 4294967296.0);
    angle_t aim_angle = mo->angle + angle_offset_bam;
    fixed_t max_dist = 2048 * FRACUNIT;

    int aim_fineangle = aim_angle >> ANGLETOFINESHIFT;
    fixed_t x2 = mo->x + FixedMul(max_dist, finecosine[aim_fineangle]);
    fixed_t y2 = mo->y + FixedMul(max_dist, finesine[aim_fineangle]);

    raycast_fraction = FRACUNIT;
    P_PathTraverse(mo->x, mo->y, x2, y2, PT_ADDLINES, PTR_LidarTraverse);

    fixed_t hit_dist = FixedMul(max_dist, raycast_fraction);
    return (float)hit_dist / 65536.0f;
}
