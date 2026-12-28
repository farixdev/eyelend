// Shared-memory contract between the Eyelend desktop app (writer) and the
// Eyelend virtual camera (reader). desktop/src/framebus.js mirrors this layout.
#pragma once
#include <stdint.h>

#define EYL_MAP_NAME   L"Local\\EyelendFrameBus.v1"
#define EYL_MAGIC      0x444C5945u  // "EYLD"
#define EYL_VERSION    1u
#define EYL_SLOTS      3
#define EYL_MAX_W      1920
#define EYL_MAX_H      1088
#define EYL_SLOT_SIZE  (EYL_MAX_W * EYL_MAX_H * 3 / 2)
#define EYL_DATA_OFF   4096
#define EYL_MAP_SIZE   (EYL_DATA_OFF + EYL_SLOTS * EYL_SLOT_SIZE)
#define EYL_CLIENTS    16
#define EYL_STALE_MS   3000

enum { EYL_FMT_NV12 = 0, EYL_FMT_I420 = 1 };
enum { EYL_FLAG_MIRROR = 1, EYL_FLAG_FILL = 2 };

struct EylSlot {            // 32 bytes. Planes are tightly packed.
  volatile uint32_t lock;   // odd while the writer is inside the slot
  uint32_t width, height;   // always even
  uint32_t format;
  uint32_t reserved[4];
};

struct EylClient {          // 64 bytes. One per app that has the camera open.
  volatile long pid;
  uint32_t width, height, fps;
  volatile uint64_t tick;   // GetTickCount64 of the last delivered frame
  char exe[40];
};

struct EylHeader {
  uint32_t magic, version;
  volatile uint32_t latest;     // slot index of the newest frame
  volatile uint32_t seq;        // increments per frame, 0 = nothing yet
  volatile uint64_t heartbeat;  // GetTickCount64 of the desktop app
  volatile uint32_t flags;
  uint32_t reserved[9];         // pads to 64
  EylSlot slots[EYL_SLOTS];     // offset 64
  uint8_t pad[1024 - 64 - 32 * EYL_SLOTS];
  EylClient clients[EYL_CLIENTS];  // offset 1024
};
static_assert(sizeof(EylSlot) == 32, "slot layout");
static_assert(sizeof(EylClient) == 64, "client layout");
static_assert(sizeof(EylHeader) == 2048, "header layout");
