// ==== FUN_00430680 @ 00430680

/* WARNING: Globals starting with '_' overlap smaller symbols at the same address */

void __fastcall FUN_00430680(int *param_1)

{
  byte bVar1;
  void *pvVar2;
  float *pfVar3;
  float *pfVar4;
  uint *puVar5;
  undefined3 extraout_var;
  int iVar6;
  int *piVar7;
  int *piVar8;
  int iVar9;
  bool bVar10;
  uint uVar11;
  uint uVar12;
  float *pfVar13;
  float fVar14;
  float10 fVar15;
  float fVar16;
  int iVar17;
  float fVar18;
  float fVar19;
  float *pfStack_9c;
  float fStack_98;
  float *pfStack_94;
  float fStack_90;
  float fStack_8c;
  float fStack_88;
  float fStack_84;
  float fStack_80;
  float fStack_7c;
  float fStack_78;
  float fStack_74;
  float fStack_70;
  float fStack_6c;
  float *pfStack_68;
  float *pfStack_64;
  float fStack_60;
  float fStack_5c;
  float fStack_58;
  float *pfStack_54;
  float *pfStack_50;
  float *pfStack_4c;
  float *pfStack_48;
  float fStack_44;
  float fStack_40;
  int iStack_3c;
  float fStack_38;
  float fStack_34;
  float fStack_30;
  float fStack_2c;
  float *pfStack_28;
  float *pfStack_24;
  float fStack_20;
  float fStack_1c;
  float fStack_18;
  float *pfStack_14;
  float fStack_10;
  float fStack_c;
  uint uStack_8;
  uint uStack_4;
  
  iVar6 = param_1[0x12];
  iVar9 = param_1[0x11];
  iVar17 = param_1[0x10];
  pvVar2 = (void *)FUN_004281c0((int)param_1);
  FUN_00423470(pvVar2,iVar17,iVar9,iVar6);
  (**(code **)(*param_1 + 0xc))();
  fVar15 = FUN_00428230((int)param_1);
  pfStack_14 = (float *)(float)fVar15;
  GetAsyncKeyState(0x58);
  FUN_00422e90(*(void **)(param_1[6] + 0x30),&fStack_70,&fStack_2c,&pfStack_9c);
  pfStack_4c = (float *)param_1[0x15];
  iStack_3c = 0;
  fStack_40 = 0.0;
  pfStack_68 = (float *)FUN_00434e70(param_1[0xf]);
  pfStack_50 = pfStack_68;
  pfVar3 = (float *)FUN_00434e80((void *)param_1[0xf],param_1[0x15]);
  pvVar2 = (void *)param_1[0xf];
  if (*(int *)((int)pvVar2 + 0x44) - 1U < (uint)param_1[0x1b]) {
    puVar5 = (uint *)(*(int *)((int)pvVar2 + 0x50) + -8 + *(int *)((int)pvVar2 + 0x44) * 8);
  }
  else {
    puVar5 = (uint *)(*(int *)((int)pvVar2 + 0x50) + param_1[0x1b] * 8);
  }
  fStack_10 = (float)*puVar5;
  pfStack_28 = pfVar3;
  if (pfVar3 == (float *)0x0) {
    pfStack_54 = (float *)param_1[0x18];
    iStack_3c = 1;
    pfStack_64 = pfStack_9c;
    fStack_98 = fStack_70;
    iVar6 = FUN_004281c0((int)param_1);
    VxMoveable::SetPosition
              (*(VxMoveable **)(iVar6 + 0x80),fStack_98,(float)pfStack_54,(float)pfStack_64,
               (VxMoveable *)0x0);
  }
  else {
    bVar10 = false;
    fStack_74 = pfVar3[1];
    fStack_90 = pfVar3[2];
    fStack_98 = pfVar3[3];
    fStack_84 = (float)param_1[0x17];
    fVar14 = pfVar3[4];
    pfStack_94 = (float *)*pfVar3;
    if (fStack_74 <= fVar14) {
      fVar16 = fStack_74;
      if (fStack_74 < fVar14) {
        fStack_74 = fVar14;
      }
    }
    else {
      fVar16 = fVar14;
    }
    fStack_88 = pfVar3[5];
    pfStack_54 = (float *)pfVar3[6];
    fStack_8c = pfVar3[7];
    if (fVar16 <= fStack_8c) {
      if (fStack_74 < fStack_8c) {
        fStack_74 = fStack_8c;
      }
    }
    else {
      fVar16 = fStack_8c;
    }
    fStack_6c = pfVar3[8];
    if ((((float)pfStack_9c <= fStack_90) && (fStack_88 <= (float)pfStack_9c)) ||
       ((fStack_90 <= (float)pfStack_9c && ((float)pfStack_9c <= fStack_88)))) {
      if (fStack_98 - (float)pfStack_94 == _DAT_00476380) {
        if (fStack_70 < (float)pfStack_94) goto LAB_00430885;
      }
      else if (fStack_70 <=
               ((float)pfStack_9c - fStack_90) /
               ((fStack_88 - fStack_90) / (fStack_98 - (float)pfStack_94)) + (float)pfStack_94) {
LAB_00430885:
        bVar10 = true;
      }
    }
    if ((((float)pfStack_9c <= fStack_88) && (fStack_6c <= (float)pfStack_9c)) ||
       ((fStack_88 <= (float)pfStack_9c && ((float)pfStack_9c <= fStack_6c)))) {
      if ((float)pfStack_54 - fStack_98 == _DAT_00476380) {
        if (fStack_70 < fStack_98) goto LAB_00430915;
      }
      else if (fStack_70 <=
               ((float)pfStack_9c - fStack_88) /
               ((fStack_6c - fStack_88) / ((float)pfStack_54 - fStack_98)) + fStack_98) {
LAB_00430915:
        bVar10 = (bool)(bVar10 ^ 1);
      }
    }
    if ((((float)pfStack_9c <= fStack_90) && (fStack_6c <= (float)pfStack_9c)) ||
       ((fStack_90 <= (float)pfStack_9c && ((float)pfStack_9c <= fStack_6c)))) {
      if ((float)pfStack_54 - (float)pfStack_94 == _DAT_00476380) {
        if (fStack_70 < (float)pfStack_94) goto LAB_004309a1;
      }
      else if (fStack_70 <=
               ((float)pfStack_9c - fStack_90) /
               ((fStack_6c - fStack_90) / ((float)pfStack_54 - (float)pfStack_94)) +
               (float)pfStack_94) {
LAB_004309a1:
        bVar10 = (bool)(bVar10 ^ 1);
      }
    }
    if (((!bVar10) || (fStack_2c < fVar16 - fStack_84)) || (fStack_84 + fStack_74 < fStack_2c)) {
      uVar12 = 0;
      puVar5 = (uint *)FUN_00434ea0(pvVar2,param_1[0x15]);
      uVar11 = *puVar5;
      if (uVar11 != 0) {
        do {
          iVar6 = FUN_00434ed0((void *)param_1[0xf],param_1[0x15],uVar12);
          pfVar4 = (float *)FUN_00434e80((void *)param_1[0xf],iVar6);
          fStack_74 = (float)param_1[0x17];
          bVar10 = false;
          pfStack_94 = (float *)*pfVar4;
          fStack_84 = pfVar4[1];
          fStack_8c = pfVar4[2];
          fStack_98 = pfVar4[3];
          fVar14 = pfVar4[4];
          if (fStack_84 <= fVar14) {
            fVar16 = fStack_84;
            if (fStack_84 < fVar14) {
              fStack_84 = fVar14;
            }
          }
          else {
            fVar16 = fVar14;
          }
          fStack_88 = pfVar4[5];
          pfStack_54 = (float *)pfVar4[6];
          fStack_90 = pfVar4[7];
          if (fVar16 <= fStack_90) {
            if (fStack_84 < fStack_90) {
              fStack_84 = fStack_90;
            }
          }
          else {
            fVar16 = fStack_90;
          }
          fStack_6c = pfVar4[8];
          if ((((float)pfStack_9c <= fStack_8c) && (fStack_88 <= (float)pfStack_9c)) ||
             ((fStack_8c <= (float)pfStack_9c && ((float)pfStack_9c <= fStack_88)))) {
            if (fStack_98 - (float)pfStack_94 == _DAT_00476380) {
              if (fStack_70 < (float)pfStack_94) goto LAB_00430dcb;
            }
            else if (fStack_70 <=
                     ((float)pfStack_9c - fStack_8c) /
                     ((fStack_88 - fStack_8c) / (fStack_98 - (float)pfStack_94)) + (float)pfStack_94
                    ) {
LAB_00430dcb:
              bVar10 = true;
            }
          }
          if ((((float)pfStack_9c <= fStack_88) && (fStack_6c <= (float)pfStack_9c)) ||
             ((fStack_88 <= (float)pfStack_9c && ((float)pfStack_9c <= fStack_6c)))) {
            if ((float)pfStack_54 - fStack_98 == _DAT_00476380) {
              if (fStack_70 < fStack_98) goto LAB_00430e5b;
            }
            else if (fStack_70 <=
                     ((float)pfStack_9c - fStack_88) /
                     ((fStack_6c - fStack_88) / ((float)pfStack_54 - fStack_98)) + fStack_98) {
LAB_00430e5b:
              bVar10 = (bool)(bVar10 ^ 1);
            }
          }
          if ((((float)pfStack_9c <= fStack_8c) && (fStack_6c <= (float)pfStack_9c)) ||
             ((fStack_8c <= (float)pfStack_9c && ((float)pfStack_9c <= fStack_6c)))) {
            if ((float)pfStack_54 - (float)pfStack_94 == _DAT_00476380) {
              if (fStack_70 < (float)pfStack_94) goto LAB_00430ee7;
            }
            else if (fStack_70 <=
                     ((float)pfStack_9c - fStack_8c) /
                     ((fStack_6c - fStack_8c) / ((float)pfStack_54 - (float)pfStack_94)) +
                     (float)pfStack_94) {
LAB_00430ee7:
              bVar10 = (bool)(bVar10 ^ 1);
            }
          }
          if (((bVar10) && (fVar16 - fStack_74 <= fStack_2c)) &&
             (fStack_2c <= fStack_74 + fStack_84)) {
            iVar6 = FUN_00434ed0((void *)param_1[0xf],param_1[0x15],uVar12);
            pfVar4 = (float *)FUN_00434e80((void *)param_1[0xf],iVar6);
            fStack_80 = pfVar4[9];
            pfStack_64 = (float *)*pfVar4;
            fStack_98 = pfVar4[1];
            fStack_7c = pfVar4[10];
            fStack_78 = pfVar4[0xb];
            pfStack_54 = (float *)pfVar4[2];
            FUN_00422e90(*(void **)(param_1[6] + 0x30),&fStack_60,&fStack_5c,&fStack_58);
            fStack_5c = fStack_5c - (float)param_1[0x18];
            pfVar4 = (float *)FUN_0042b0c0(&fStack_20,&fStack_80);
            fStack_80 = *pfVar4;
            fStack_7c = pfVar4[1];
            fStack_78 = pfVar4[2];
            if (fStack_7c < _DAT_00476380) {
              fStack_7c = -fStack_7c;
            }
            fVar14 = ((_DAT_00476384 / fStack_7c) *
                      (((float)pfStack_54 - fStack_58) * fStack_78 +
                      ((float)pfStack_64 - fStack_60) * fStack_80) + fStack_98) - fStack_5c;
            if (param_1[0x1a] != 0) {
              if (fVar14 <= _DAT_00476380) {
                if ((float)_DAT_00476388 <= fVar14) {
                  param_1[0x16] = 0;
                }
                else {
                  param_1[0x16] = 1;
                }
                if (fVar14 <= (float)_DAT_00476390) {
                  fVar14 = (float)_DAT_00476390;
                }
              }
              else {
                fVar16 = fVar14 * fStack_7c;
                fVar14 = fVar16 * fStack_7c;
                fStack_60 = fVar16 * fStack_80 + fStack_60;
                fStack_58 = fVar16 * fStack_78 + fStack_58;
              }
            }
            fStack_5c = fVar14 + fStack_5c + (float)param_1[0x18];
            FUN_0042cbf0(*(void **)(param_1[6] + 0x30),fStack_60,fStack_5c,fStack_58);
            FUN_00422f80(*(void **)(param_1[6] + 0x30),&fStack_38,&fStack_34,&fStack_30);
            if (_DAT_00476398 < ABS(fStack_7c - fStack_34)) {
              FUN_00416440(&fStack_20,fStack_7c * fStack_30 - fStack_78 * fStack_34,
                           fStack_78 * fStack_38 - fStack_80 * fStack_30,
                           fStack_80 * fStack_34 - fStack_7c * fStack_38);
              fVar15 = FUN_00416530(&fStack_20);
              pfStack_64 = (float *)(float)SQRT(fVar15);
              fVar15 = (float10)FUN_00465ba0();
              fStack_98 = (float)fVar15;
              if ((param_1[0x1a] != 0) && ((float)_DAT_004763a0 <= fStack_98)) {
                fStack_98 = (float)_DAT_004763a0;
              }
              FUN_0042cbc0(*(void **)(param_1[6] + 0x30),fStack_20,fStack_1c,fStack_18,fStack_98);
            }
            param_1[0x13] = param_1[0x15];
            iVar6 = FUN_00434ed0((void *)param_1[0xf],param_1[0x15],uVar12);
            param_1[0x15] = iVar6;
            goto LAB_004311c7;
          }
          uVar12 = uVar12 + 1;
        } while (uVar12 < uVar11);
      }
    }
    else {
      fStack_80 = pfVar3[9];
      pfStack_54 = (float *)*pfVar3;
      fStack_98 = pfVar3[1];
      pfStack_64 = (float *)pfVar3[2];
      fStack_7c = pfVar3[10];
      fStack_78 = pfVar3[0xb];
      FUN_00422e90(*(void **)(param_1[6] + 0x30),&fStack_60,&fStack_5c,&fStack_58);
      fStack_5c = fStack_5c - (float)param_1[0x18];
      pfVar4 = (float *)FUN_0042b0c0(&fStack_20,&fStack_80);
      fStack_80 = *pfVar4;
      fStack_7c = pfVar4[1];
      fStack_78 = pfVar4[2];
      if (fStack_7c < _DAT_00476380) {
        fStack_7c = -fStack_7c;
      }
      fVar14 = ((_DAT_00476384 / fStack_7c) *
                (((float)pfStack_54 - fStack_60) * fStack_80 +
                ((float)pfStack_64 - fStack_58) * fStack_78) + fStack_98) - fStack_5c;
      if (param_1[0x1a] != 0) {
        if (fVar14 <= _DAT_00476380) {
          if ((float)_DAT_00476388 <= fVar14) {
            param_1[0x16] = 0;
          }
          else {
            param_1[0x16] = 1;
          }
          if (fVar14 <= (float)_DAT_00476390) {
            fVar14 = (float)_DAT_00476390;
          }
        }
        else {
          fVar16 = fVar14 * fStack_7c;
          fVar14 = fVar16 * fStack_7c;
          fStack_60 = fVar16 * fStack_80 + fStack_60;
          fStack_58 = fVar16 * fStack_78 + fStack_58;
        }
      }
      fStack_5c = fVar14 + fStack_5c + (float)param_1[0x18];
      VxMoveable::SetPosition
                (*(VxMoveable **)(*(int *)(param_1[6] + 0x30) + 0x80),fStack_60,fStack_5c,fStack_58,
                 (VxMoveable *)0x0);
      FUN_00422f80(*(void **)(param_1[6] + 0x30),&fStack_38,&fStack_34,&fStack_30);
      if (_DAT_00476398 < ABS(fStack_7c - fStack_34)) {
        FUN_00416440(&fStack_20,fStack_7c * fStack_30 - fStack_78 * fStack_34,
                     fStack_78 * fStack_38 - fStack_80 * fStack_30,
                     fStack_80 * fStack_34 - fStack_7c * fStack_38);
        fVar15 = FUN_00416530(&fStack_20);
        pfStack_64 = (float *)(float)SQRT(fVar15);
        fVar15 = (float10)FUN_00465ba0();
        fStack_98 = (float)fVar15;
        if ((param_1[0x1a] != 0) && ((float)_DAT_004763a0 <= fStack_98)) {
          fStack_98 = (float)_DAT_004763a0;
        }
        FUN_0042cbc0(*(void **)(param_1[6] + 0x30),fStack_20,fStack_1c,fStack_18,fStack_98);
      }
LAB_004311c7:
      iStack_3c = 1;
    }
    pfVar4 = pfStack_68;
    if (iStack_3c == 0) {
      pfStack_64 = (float *)(uint)((uint)param_1[0x13] <= (uint)param_1[0x15]);
      if (pfStack_50 != (float *)0x0) {
        pfVar13 = pfStack_4c;
        do {
          fStack_74 = pfVar3[1];
          bVar10 = false;
          fStack_90 = pfVar3[2];
          fStack_98 = pfVar3[3];
          pfStack_54 = (float *)param_1[0x17];
          fVar14 = pfVar3[4];
          pfStack_94 = (float *)*pfVar3;
          if (fStack_74 <= fVar14) {
            fVar16 = fStack_74;
            if (fStack_74 < fVar14) {
              fStack_74 = fVar14;
            }
          }
          else {
            fVar16 = fVar14;
          }
          fStack_88 = pfVar3[5];
          pfStack_28 = (float *)pfVar3[6];
          fStack_8c = pfVar3[7];
          if (fVar16 <= fStack_8c) {
            if (fStack_74 < fStack_8c) {
              fStack_74 = fStack_8c;
            }
          }
          else {
            fVar16 = fStack_8c;
          }
          fStack_6c = pfVar3[8];
          if ((((float)pfStack_9c <= fStack_90) && (fStack_88 <= (float)pfStack_9c)) ||
             ((fStack_90 <= (float)pfStack_9c && ((float)pfStack_9c <= fStack_88)))) {
            if (fStack_98 - (float)pfStack_94 == _DAT_00476380) {
              if (fStack_70 < (float)pfStack_94) goto LAB_0043133f;
            }
            else if (fStack_70 <=
                     ((float)pfStack_9c - fStack_90) /
                     ((fStack_88 - fStack_90) / (fStack_98 - (float)pfStack_94)) + (float)pfStack_94
                    ) {
LAB_0043133f:
              bVar10 = true;
            }
          }
          if ((((float)pfStack_9c <= fStack_88) && (fStack_6c <= (float)pfStack_9c)) ||
             ((fStack_88 <= (float)pfStack_9c && ((float)pfStack_9c <= fStack_6c)))) {
            if ((float)pfStack_28 - fStack_98 == _DAT_00476380) {
              if (fStack_70 < fStack_98) goto LAB_004313d2;
            }
            else if (fStack_70 <=
                     ((float)pfStack_9c - fStack_88) /
                     ((fStack_6c - fStack_88) / ((float)pfStack_28 - fStack_98)) + fStack_98) {
LAB_004313d2:
              bVar10 = (bool)(bVar10 ^ 1);
            }
          }
          if ((((float)pfStack_9c <= fStack_90) && (fStack_6c <= (float)pfStack_9c)) ||
             ((fStack_90 <= (float)pfStack_9c && ((float)pfStack_9c <= fStack_6c)))) {
            if ((float)pfStack_28 - (float)pfStack_94 == _DAT_00476380) {
              if (fStack_70 < (float)pfStack_94) goto LAB_00431461;
            }
            else if (fStack_70 <=
                     ((float)pfStack_9c - fStack_90) /
                     ((fStack_6c - fStack_90) / ((float)pfStack_28 - (float)pfStack_94)) +
                     (float)pfStack_94) {
LAB_00431461:
              bVar10 = (bool)(bVar10 ^ 1);
            }
          }
          if (((bVar10) && (fVar16 - (float)pfStack_54 <= fStack_2c)) &&
             (fStack_2c <= (float)pfStack_54 + fStack_74)) {
            fStack_80 = pfVar3[9];
            pfStack_64 = (float *)*pfVar3;
            fStack_98 = pfVar3[1];
            pfStack_54 = (float *)pfVar3[2];
            fStack_7c = pfVar3[10];
            fStack_78 = pfVar3[0xb];
            pfStack_28 = pfVar3;
            FUN_00422e90(*(void **)(param_1[6] + 0x30),&fStack_60,&fStack_5c,&fStack_58);
            fStack_5c = fStack_5c - (float)param_1[0x18];
            pfVar3 = (float *)FUN_0042b0c0(&fStack_20,&fStack_80);
            fStack_80 = *pfVar3;
            fStack_7c = pfVar3[1];
            fStack_78 = pfVar3[2];
            if (fStack_7c < _DAT_00476380) {
              fStack_7c = -fStack_7c;
            }
            fVar14 = ((_DAT_00476384 / fStack_7c) *
                      (((float)pfStack_54 - fStack_58) * fStack_78 +
                      ((float)pfStack_64 - fStack_60) * fStack_80) + fStack_98) - fStack_5c;
            if (param_1[0x1a] != 0) {
              if (fVar14 <= _DAT_00476380) {
                if ((float)_DAT_00476388 <= fVar14) {
                  param_1[0x16] = 0;
                }
                else {
                  param_1[0x16] = 1;
                }
                if (fVar14 <= (float)_DAT_00476390) {
                  fVar14 = (float)_DAT_00476390;
                }
              }
              else {
                fVar16 = fVar14 * fStack_7c;
                fVar14 = fVar16 * fStack_7c;
                fStack_60 = fVar16 * fStack_80 + fStack_60;
                fStack_58 = fVar16 * fStack_78 + fStack_58;
              }
            }
            fStack_5c = fVar14 + fStack_5c + (float)param_1[0x18];
            FUN_0042cbf0(*(void **)(param_1[6] + 0x30),fStack_60,fStack_5c,fStack_58);
            FUN_00422f80(*(void **)(param_1[6] + 0x30),&fStack_38,&fStack_34,&fStack_30);
            if (_DAT_00476398 < ABS(fStack_7c - fStack_34)) {
              FUN_00416440(&fStack_20,fStack_7c * fStack_30 - fStack_78 * fStack_34,
                           fStack_78 * fStack_38 - fStack_80 * fStack_30,
                           fStack_80 * fStack_34 - fStack_7c * fStack_38);
              fVar15 = FUN_00416530(&fStack_20);
              pfStack_64 = (float *)(float)SQRT(fVar15);
              fVar15 = (float10)FUN_00465ba0();
              fStack_98 = (float)fVar15;
              if ((param_1[0x1a] != 0) && ((float)_DAT_004763a0 <= fStack_98)) {
                fStack_98 = (float)_DAT_004763a0;
              }
              FUN_0042cbc0(*(void **)(param_1[6] + 0x30),fStack_20,fStack_1c,fStack_18,fStack_98);
            }
            iVar6 = param_1[0x15];
            param_1[0x15] = (int)pfVar13;
            param_1[0x13] = iVar6;
            iStack_3c = 1;
            goto LAB_004317b4;
          }
          pfStack_50 = (float *)((int)pfStack_50 + -1);
          if (pfStack_64 == (float *)0x0) {
            pfVar13 = (float *)((int)pfVar13 + -1);
            pfVar3 = pfVar3 + -0xc;
            if ((int)pfVar13 < 0) {
              pfVar13 = (float *)((int)pfVar4 + -1);
              goto LAB_004314c1;
            }
          }
          else {
            pfVar13 = (float *)((int)pfVar13 + 1);
            pfVar3 = pfVar3 + 0xc;
            if ((int)pfVar4 <= (int)pfVar13) {
              pfVar13 = (float *)0x0;
LAB_004314c1:
              pfVar3 = (float *)FUN_00434e80((void *)param_1[0xf],(int)pfVar13);
            }
          }
        } while (pfStack_50 != (float *)0x0);
        pfStack_28 = pfVar3;
      }
    }
  }
LAB_004317b4:
  bVar1 = FUN_00432ab0(param_1,fStack_70,(float)pfStack_9c,param_1[0x1b]);
  fVar14 = fStack_10;
  pfStack_64 = (float *)CONCAT31(extraout_var,bVar1);
  if (pfStack_64 == (float *)0x0) {
    param_1[0x14] = 1;
    fVar14 = 1.4013e-45;
    if (iStack_3c != 0) {
      FUN_00432830(param_1,fStack_70,fStack_2c,pfStack_9c);
    }
  }
  else {
    uVar11 = 0;
    if (fStack_10 != 0.0) {
      do {
        iVar6 = param_1[0xf];
        if (*(int *)(iVar6 + 0x44) - 1U < (uint)param_1[0x1b]) {
          piVar7 = (int *)(*(int *)(iVar6 + 0x50) + -8 + *(int *)(iVar6 + 0x44) * 8);
        }
        else {
          piVar7 = (int *)(*(int *)(iVar6 + 0x50) + param_1[0x1b] * 8);
        }
        if (*piVar7 - 1U < uVar11) {
          puVar5 = (uint *)(piVar7[1] + -4 + *piVar7 * 4);
        }
        else {
          puVar5 = (uint *)(piVar7[1] + uVar11 * 4);
        }
        uVar12 = *puVar5;
        iVar6 = FUN_004329a0(param_1,fStack_70,(float)pfStack_9c,uVar12);
        if (iVar6 != 0) {
          FUN_00432bd0(param_1,uVar12);
          if (iStack_3c != 0) {
            FUN_00432830(param_1,fStack_70,fStack_2c,pfStack_9c);
          }
          fVar14 = 1.4013e-45;
          param_1[0x14] = 1;
          goto LAB_0043186b;
        }
        uVar11 = uVar11 + 1;
      } while (uVar11 < (uint)fVar14);
    }
    fVar14 = fStack_40;
  }
LAB_0043186b:
  if ((fVar14 == 0.0) && (iVar6 = FUN_00432920(param_1,fStack_70,(float)pfStack_9c), iVar6 != 0)) {
    if (iStack_3c != 0) {
      FUN_00432830(param_1,fStack_70,fStack_2c,pfStack_9c);
    }
    fVar14 = 1.4013e-45;
    param_1[0x14] = 1;
  }
  if (((iStack_3c != 0) && (fVar14 != 0.0)) || (param_1[0x14] == 0)) goto LAB_004327cf;
  iVar6 = param_1[0xf];
  uVar11 = param_1[0x1b];
  if (*(int *)(iVar6 + 0x3c) - 1U < uVar11) {
    piVar7 = (int *)(*(int *)(iVar6 + 0x40) + -4 + *(int *)(iVar6 + 0x3c) * 4);
  }
  else {
    piVar7 = (int *)(*(int *)(iVar6 + 0x40) + uVar11 * 4);
  }
  pfVar3 = *(float **)(*piVar7 + 4);
  if (*(int *)(iVar6 + 0x3c) - 1U < uVar11) {
    piVar7 = (int *)(*(int *)(iVar6 + 0x40) + -4 + *(int *)(iVar6 + 0x3c) * 4);
  }
  else {
    piVar7 = (int *)(*(int *)(iVar6 + 0x40) + uVar11 * 4);
  }
  fStack_40 = *(float *)(*piVar7 + 8);
  if (*(int *)(iVar6 + 0x3c) - 1U < uVar11) {
    piVar7 = (int *)(*(int *)(iVar6 + 0x40) + -4 + *(int *)(iVar6 + 0x3c) * 4);
  }
  else {
    piVar7 = (int *)(*(int *)(iVar6 + 0x40) + uVar11 * 4);
  }
  fVar14 = *(float *)(*piVar7 + 0xc);
  if (*(int *)(iVar6 + 0x3c) - 1U < uVar11) {
    piVar7 = (int *)(*(int *)(iVar6 + 0x40) + -4 + *(int *)(iVar6 + 0x3c) * 4);
  }
  else {
    piVar7 = (int *)(*(int *)(iVar6 + 0x40) + uVar11 * 4);
  }
  uVar12 = *(uint *)(*piVar7 + 0x10);
  fStack_8c = 0.0;
  if (((uint)pfStack_64 & 8) == 0) {
    if (((uint)pfStack_64 & 2) != 0) {
      fStack_8c = 2.8026e-45;
    }
  }
  else {
    fStack_8c = 1.4013e-45;
  }
  fStack_98 = fStack_70 - (float)param_1[0x10];
  fStack_88 = (float)pfStack_9c - (float)param_1[0x12];
  fStack_c = fVar14;
  if (((uint)pfStack_64 & 5) == 0) {
    iVar9 = *(int *)(iVar6 + 0x34);
    if (fStack_8c == 1.4013e-45) {
      if ((float *)(iVar9 - 1U) < pfVar3) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + iVar9 * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)pfVar3 * 4);
      }
      if ((float *)(*(int *)(iVar6 + 0x34) - 1U) < pfVar3) {
        piVar8 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar8 = (int *)(*(int *)(iVar6 + 0x38) + (int)pfVar3 * 4);
      }
      pfStack_68 = *(float **)(*piVar8 + 8);
      if (*(int *)(iVar6 + 0x34) - 1U < (uint)fVar14) {
        piVar8 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar8 = (int *)(*(int *)(iVar6 + 0x38) + (int)fVar14 * 4);
      }
      pfStack_54 = (float *)(*(float *)(*piVar8 + 4) - *(float *)(*piVar7 + 4));
      if (*(int *)(iVar6 + 0x34) - 1U < (uint)fVar14) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)fVar14 * 4);
      }
    }
    else {
      if (iVar9 - 1U < (uint)fStack_40) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + iVar9 * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)fStack_40 * 4);
      }
      if (*(int *)(iVar6 + 0x34) - 1U < (uint)fStack_40) {
        piVar8 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar8 = (int *)(*(int *)(iVar6 + 0x38) + (int)fStack_40 * 4);
      }
      pfStack_68 = *(float **)(*piVar8 + 8);
      if (*(int *)(iVar6 + 0x34) - 1U < uVar12) {
        piVar8 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar8 = (int *)(*(int *)(iVar6 + 0x38) + uVar12 * 4);
      }
      pfStack_54 = (float *)(*(float *)(*piVar8 + 4) - *(float *)(*piVar7 + 4));
      if (*(int *)(iVar6 + 0x34) - 1U < uVar12) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + uVar12 * 4);
      }
    }
    pfStack_68 = (float *)(*(float *)(*piVar7 + 8) - (float)pfStack_68);
    fStack_6c = (float)(uint)(_DAT_00476380 <=
                             fStack_88 * (float)pfStack_68 + fStack_98 * (float)pfStack_54);
    if (fStack_6c == 0.0) {
      pfStack_54 = (float *)-(float)pfStack_54;
      pfStack_94 = (float *)-(float)pfStack_68;
    }
    else {
LAB_00431d9d:
      pfStack_94 = pfStack_68;
    }
  }
  else {
    pfStack_54 = pfVar3;
    fStack_44 = (float)uVar12;
    if (((uint)pfStack_64 & 4) == 0) {
      fStack_6c = 0.0;
      FUN_00432bf0(param_1,(int)pfVar3,(int)fStack_40,uVar11,(int *)&pfStack_24,&uStack_4,&uStack_8)
      ;
      if ((pfStack_24 == (float *)0x0) && (uStack_4 == 0)) {
        fStack_10 = (float)param_1[0x12];
        pfStack_64 = (float *)param_1[0x11];
        pfStack_14 = (float *)param_1[0x10];
        iVar6 = FUN_004281c0((int)param_1);
        pfVar3 = pfStack_14;
        pfVar4 = pfStack_64;
        goto LAB_00431f36;
      }
      iVar6 = param_1[0xf];
      if ((float *)(*(int *)(iVar6 + 0x34) - 1U) < pfVar3) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)pfVar3 * 4);
      }
      pfStack_94 = *(float **)(*piVar7 + 4);
      if ((float *)(*(int *)(iVar6 + 0x34) - 1U) < pfVar3) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)pfVar3 * 4);
      }
      fStack_84 = *(float *)(*piVar7 + 8);
      if (*(int *)(iVar6 + 0x34) - 1U < (uint)fStack_40) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)fStack_40 * 4);
      }
      pfStack_50 = *(float **)(*piVar7 + 4);
      if (*(int *)(iVar6 + 0x34) - 1U < (uint)fStack_40) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)fStack_40 * 4);
      }
      pfStack_68 = *(float **)(*piVar7 + 8);
      if ((float *)(*(int *)(iVar6 + 0x34) - 1U) < pfStack_24) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)pfStack_24 * 4);
      }
      fStack_74 = *(float *)(*piVar7 + 4);
      if ((float *)(*(int *)(iVar6 + 0x34) - 1U) < pfStack_24) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)pfStack_24 * 4);
      }
      pfStack_48 = *(float **)(*piVar7 + 8);
      if (*(int *)(iVar6 + 0x34) - 1U < uStack_4) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + uStack_4 * 4);
      }
      fVar14 = *(float *)(*piVar7 + 4);
      if (*(int *)(iVar6 + 0x34) - 1U < uStack_4) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + uStack_4 * 4);
      }
      pfVar3 = *(float **)(*piVar7 + 8);
      fStack_90 = fVar14;
      pfStack_4c = pfVar3;
      if (((float)pfStack_68 - fStack_84) * ((float)pfVar3 - (float)pfStack_48) +
          (fVar14 - fStack_74) * ((float)pfStack_50 - (float)pfStack_94) < _DAT_00476380) {
        fStack_90 = fStack_74;
        fStack_74 = fVar14;
        pfStack_64 = pfVar3;
        pfStack_4c = pfStack_48;
        pfStack_48 = pfVar3;
      }
      if (fStack_8c == 1.4013e-45) {
        if (*(int *)(iVar6 + 0x34) - 1U < (uint)fStack_c) {
          piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
        }
        else {
          piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)fStack_c * 4);
        }
        if (*(int *)(iVar6 + 0x34) - 1U < (uint)fStack_c) {
          piVar8 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
        }
        else {
          piVar8 = (int *)(*(int *)(iVar6 + 0x38) + (int)fStack_c * 4);
        }
        pfVar3 = (float *)(fStack_74 - (float)pfStack_94);
        pfStack_48 = (float *)((float)pfStack_48 - fStack_84);
        pfStack_54 = (float *)((float)pfStack_94 - *(float *)(*piVar7 + 4));
        pfStack_94 = (float *)(fStack_84 - *(float *)(*piVar8 + 8));
        if (_DAT_00476380 <=
            (float)pfStack_48 * (float)pfStack_54 - (float)pfVar3 * (float)pfStack_94)
        goto LAB_00432171;
      }
      else if (fStack_8c == 2.8026e-45) {
        if (*(int *)(iVar6 + 0x34) - 1U < (uint)fStack_44) {
          piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
        }
        else {
          piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)fStack_44 * 4);
        }
        if (*(int *)(iVar6 + 0x34) - 1U < (uint)fStack_44) {
          piVar8 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
        }
        else {
          piVar8 = (int *)(*(int *)(iVar6 + 0x38) + (int)fStack_44 * 4);
        }
        pfStack_54 = (float *)(fStack_90 - (float)pfStack_50);
        pfStack_4c = (float *)((float)pfStack_4c - (float)pfStack_68);
        pfStack_50 = (float *)((float)pfStack_50 - *(float *)(*piVar7 + 4));
        pfStack_68 = (float *)((float)pfStack_68 - *(float *)(*piVar8 + 8));
        if ((float)pfStack_4c * (float)pfStack_50 - (float)pfStack_54 * (float)pfStack_68 <
            _DAT_00476380) {
          pfStack_94 = pfStack_4c;
        }
        else {
          pfStack_54 = pfStack_50;
          pfStack_94 = pfStack_68;
        }
      }
      else {
        bVar1 = FUN_00432ab0(param_1,fStack_70,(float)pfStack_9c,uStack_8);
        if ((bVar1 & 8) == 0) {
          if ((bVar1 & 2) == 0) goto LAB_0043228a;
          pfStack_54 = (float *)(fStack_90 - (float)pfStack_50);
          pfStack_94 = (float *)((float)pfStack_4c - (float)pfStack_68);
          fStack_8c = 2.8026e-45;
        }
        else {
          pfStack_54 = (float *)(fStack_74 - (float)pfStack_94);
          pfStack_94 = (float *)((float)pfStack_48 - fStack_84);
          fStack_8c = 1.4013e-45;
        }
      }
    }
    else {
      fStack_6c = 1.4013e-45;
      FUN_00432bf0(param_1,(int)fVar14,uVar12,uVar11,(int *)&uStack_4,&pfStack_64,&uStack_8);
      if ((uStack_4 == 0) && (pfStack_64 == (float *)0x0)) {
        fStack_10 = (float)param_1[0x12];
        pfStack_14 = (float *)param_1[0x11];
        pfStack_28 = (float *)param_1[0x10];
        iVar6 = FUN_004281c0((int)param_1);
        pfVar3 = pfStack_28;
        pfVar4 = pfStack_14;
LAB_00431f36:
        VxMoveable::SetPosition
                  (*(VxMoveable **)(iVar6 + 0x80),(float)pfVar3,(float)pfVar4,fStack_10,
                   (VxMoveable *)0x0);
        *(undefined4 *)param_1[0x19] = 0;
        return;
      }
      iVar6 = param_1[0xf];
      if (*(int *)(iVar6 + 0x34) - 1U < (uint)fVar14) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)fVar14 * 4);
      }
      pfStack_50 = *(float **)(*piVar7 + 4);
      if (*(int *)(iVar6 + 0x34) - 1U < (uint)fVar14) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)fVar14 * 4);
      }
      pfStack_68 = *(float **)(*piVar7 + 8);
      if (*(int *)(iVar6 + 0x34) - 1U < uVar12) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + uVar12 * 4);
      }
      fStack_84 = *(float *)(*piVar7 + 4);
      if (*(int *)(iVar6 + 0x34) - 1U < uVar12) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + uVar12 * 4);
      }
      pfStack_94 = *(float **)(*piVar7 + 8);
      if (*(int *)(iVar6 + 0x34) - 1U < uStack_4) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + uStack_4 * 4);
      }
      fStack_74 = *(float *)(*piVar7 + 4);
      if (*(int *)(iVar6 + 0x34) - 1U < uStack_4) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + uStack_4 * 4);
      }
      pfStack_48 = *(float **)(*piVar7 + 8);
      if ((float *)(*(int *)(iVar6 + 0x34) - 1U) < pfStack_64) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)pfStack_64 * 4);
      }
      fVar14 = *(float *)(*piVar7 + 4);
      if ((float *)(*(int *)(iVar6 + 0x34) - 1U) < pfStack_64) {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
      }
      else {
        piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)pfStack_64 * 4);
      }
      pfVar3 = *(float **)(*piVar7 + 8);
      fStack_90 = fVar14;
      pfStack_4c = pfVar3;
      if (((float)pfStack_94 - (float)pfStack_68) * ((float)pfVar3 - (float)pfStack_48) +
          (fVar14 - fStack_74) * (fStack_84 - (float)pfStack_50) < _DAT_00476380) {
        fStack_90 = fStack_74;
        fStack_74 = fVar14;
        pfStack_4c = pfStack_48;
        pfStack_48 = pfVar3;
        pfStack_24 = pfVar3;
      }
      if (fStack_8c == 1.4013e-45) {
        if ((float *)(*(int *)(iVar6 + 0x34) - 1U) < pfStack_54) {
          piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
        }
        else {
          piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)pfStack_54 * 4);
        }
        if ((float *)(*(int *)(iVar6 + 0x34) - 1U) < pfStack_54) {
          piVar8 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
        }
        else {
          piVar8 = (int *)(*(int *)(iVar6 + 0x38) + (int)pfStack_54 * 4);
        }
        pfVar3 = (float *)(fStack_74 - (float)pfStack_50);
        pfStack_48 = (float *)((float)pfStack_48 - (float)pfStack_68);
        pfStack_50 = (float *)((float)pfStack_50 - *(float *)(*piVar7 + 4));
        pfStack_68 = (float *)((float)pfStack_68 - *(float *)(*piVar8 + 8));
        if (_DAT_00476380 <=
            (float)pfStack_48 * (float)pfStack_50 - (float)pfVar3 * (float)pfStack_68) {
          pfStack_54 = pfStack_50;
          goto LAB_00431d9d;
        }
LAB_00432171:
        pfStack_54 = pfVar3;
        pfStack_94 = pfStack_48;
      }
      else if (fStack_8c == 2.8026e-45) {
        if (*(int *)(iVar6 + 0x34) - 1U < (uint)fStack_40) {
          piVar7 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
        }
        else {
          piVar7 = (int *)(*(int *)(iVar6 + 0x38) + (int)fStack_40 * 4);
        }
        if (*(int *)(iVar6 + 0x34) - 1U < (uint)fStack_40) {
          piVar8 = (int *)(*(int *)(iVar6 + 0x38) + -4 + *(int *)(iVar6 + 0x34) * 4);
        }
        else {
          piVar8 = (int *)(*(int *)(iVar6 + 0x38) + (int)fStack_40 * 4);
        }
        pfStack_4c = (float *)((float)pfStack_4c - (float)pfStack_94);
        pfStack_54 = (float *)(fStack_84 - *(float *)(*piVar7 + 4));
        pfStack_94 = (float *)((float)pfStack_94 - *(float *)(*piVar8 + 8));
        if ((float)pfStack_4c * (float)pfStack_54 - (fStack_90 - fStack_84) * (float)pfStack_94 <
            _DAT_00476380) {
        }
        else {
          pfStack_54 = (float *)(fStack_90 - fStack_84);
          pfStack_94 = pfStack_4c;
        }
      }
      else {
        bVar1 = FUN_00432ab0(param_1,fStack_70,(float)pfStack_9c,uStack_8);
        if ((bVar1 & 8) == 0) {
          if ((bVar1 & 2) == 0) {
LAB_0043228a:
            pfStack_94 = pfStack_94;
          }
          else {
            pfStack_54 = (float *)(fStack_90 - fStack_84);
            fStack_8c = 2.8026e-45;
            pfStack_94 = (float *)((float)pfStack_4c - (float)pfStack_94);
          }
        }
        else {
          pfStack_54 = (float *)(fStack_74 - (float)pfStack_50);
          fStack_8c = 1.4013e-45;
          pfStack_94 = (float *)((float)pfStack_48 - (float)pfStack_68);
        }
      }
    }
  }
  fVar18 = SQRT((float)pfStack_94 * (float)pfStack_94 + (float)pfStack_54 * (float)pfStack_54);
  fStack_84 = 0.0;
  fVar16 = SQRT(fStack_88 * fStack_88 + fStack_98 * fStack_98);
  fVar14 = (float)pfStack_54 / fVar18;
  fVar18 = (float)pfStack_94 / fVar18;
  fStack_44 = ABS(fVar18 * fStack_88 + fVar14 * fStack_98);
  pfStack_64 = (float *)(fStack_44 * (float)param_1[0x1d] * (float)pfStack_14);
  if (fVar16 != _DAT_00476380) {
    fStack_88 = fStack_88 / fVar16;
    fStack_84 = ABS((fVar18 * (fStack_98 / fVar16) - fVar14 * fStack_88) * (float)param_1[0x1e]);
    if (fStack_84 <= (float)param_1[0x1f]) {
      fStack_84 = (float)param_1[0x1f];
    }
  }
  fVar16 = fVar14 * (float)pfStack_64 + (float)param_1[0x10];
  fVar14 = fVar18 * (float)pfStack_64 + (float)param_1[0x12];
  pfStack_94 = (float *)fVar14;
  pfStack_54 = (float *)fVar16;
  fStack_40 = (float)FUN_00432da0(param_1,fVar16,fVar14,(uint)fStack_10);
  pfVar3 = pfStack_28;
  if (pfStack_28 != (float *)0x0) {
    iStack_3c = FUN_00432e90(param_1,fVar16,fStack_2c,fVar14);
  }
  if ((fStack_40 == 0.0) || (iStack_3c == 0)) {
    fStack_44 = (float)param_1[0x12];
    fStack_c = (float)param_1[0x11];
    pfStack_24 = (float *)param_1[0x10];
    iVar6 = FUN_004281c0((int)param_1);
    VxMoveable::SetPosition
              (*(VxMoveable **)(iVar6 + 0x80),(float)pfStack_24,fStack_c,fStack_44,(VxMoveable *)0x0
              );
  }
  else {
    fStack_44 = (float)param_1[0x11];
    iVar6 = FUN_004281c0((int)param_1);
    VxMoveable::SetPosition
              (*(VxMoveable **)(iVar6 + 0x80),fVar16,fStack_44,fVar14,(VxMoveable *)0x0);
    FUN_00432830(param_1,fVar16,param_1[0x11],fVar14);
  }
  if (pfVar3 != (float *)0x0) {
    if (iStack_3c == 0) goto LAB_004327cf;
    fStack_44 = *pfVar3;
    pfStack_24 = (float *)pfVar3[1];
    fStack_c = pfVar3[2];
    FUN_00432e70(&fStack_80,pfVar3[9],pfVar3[10],pfVar3[0xb]);
    FUN_00422e90(*(void **)(param_1[6] + 0x30),&fStack_60,&fStack_5c,&fStack_58);
    fStack_5c = fStack_5c - (float)param_1[0x18];
    pfVar3 = (float *)FUN_0042b0c0(&fStack_20,&fStack_80);
    fStack_80 = *pfVar3;
    fStack_7c = pfVar3[1];
    fStack_78 = pfVar3[2];
    if (fStack_7c < _DAT_00476380) {
      fStack_7c = -fStack_7c;
    }
    fVar14 = ((_DAT_00476384 / fStack_7c) *
              ((fStack_c - fStack_58) * fStack_78 + (fStack_44 - fStack_60) * fStack_80) +
             (float)pfStack_24) - fStack_5c;
    if (param_1[0x1a] != 0) {
      if (fVar14 <= _DAT_00476380) {
        if ((float)_DAT_00476388 <= fVar14) {
          param_1[0x16] = 0;
        }
        else {
          param_1[0x16] = 1;
        }
        if (fVar14 <= (float)_DAT_00476390) {
          fVar14 = (float)_DAT_00476390;
        }
      }
      else {
        fVar16 = fVar14 * fStack_7c;
        fVar14 = fVar16 * fStack_7c;
        fStack_60 = fVar16 * fStack_80 + fStack_60;
        fStack_58 = fVar16 * fStack_78 + fStack_58;
      }
    }
    fStack_5c = fVar14 + fStack_5c + (float)param_1[0x18];
    FUN_0042cbf0(*(void **)(param_1[6] + 0x30),fStack_60,fStack_5c,fStack_58);
    FUN_00422f80(*(void **)(param_1[6] + 0x30),&fStack_38,&fStack_34,&fStack_30);
    if (_DAT_00476398 < ABS(fStack_7c - fStack_34)) {
      FUN_00416440(&fStack_20,fStack_7c * fStack_30 - fStack_78 * fStack_34,
                   fStack_78 * fStack_38 - fStack_80 * fStack_30,
                   fStack_80 * fStack_34 - fStack_7c * fStack_38);
      fVar15 = FUN_00416530(&fStack_20);
      fStack_44 = (float)SQRT(fVar15);
      fVar15 = (float10)FUN_00465ba0();
      fStack_40 = (float)fVar15;
      if ((param_1[0x1a] != 0) && ((float)_DAT_004763a0 <= fStack_40)) {
        fStack_40 = (float)_DAT_004763a0;
      }
      FUN_0042cbc0(*(void **)(param_1[6] + 0x30),fStack_20,fStack_1c,fStack_18,fStack_40);
    }
    FUN_00422e90(*(void **)(param_1[6] + 0x30),&fStack_70,&fStack_2c,&pfStack_9c);
    FUN_00432830(param_1,fStack_70,fStack_2c,pfStack_9c);
  }
  if (iStack_3c != 0) {
    if (((fStack_8c == 1.4013e-45) && (fStack_6c != 0.0)) ||
       ((fStack_8c == 2.8026e-45 && (fStack_6c == 0.0)))) {
      if (param_1[0x20] != 1) {
        iVar6 = FUN_004281c0((int)param_1);
        VxMoveable::Rotate(*(VxMoveable **)(iVar6 + 0x80),0.0,1.0,0.0,
                           -(fStack_84 * (float)pfStack_14),*(VxMoveable **)(iVar6 + 0x80));
        fStack_44 = -(fStack_84 / (float)param_1[0x1e]);
        iVar6 = FUN_004281c0((int)param_1);
        *(float *)(iVar6 + 0x74) = fStack_44;
      }
    }
    else if (param_1[0x20] != 2) {
      fVar14 = fStack_84 * (float)pfStack_14;
      fVar19 = 0.0;
      fVar18 = 1.0;
      fVar16 = 0.0;
      pvVar2 = (void *)FUN_004281c0((int)param_1);
      FUN_004332a0(pvVar2,fVar16,fVar18,fVar19,fVar14);
      fStack_44 = fStack_84 / (float)param_1[0x1e];
      iVar6 = FUN_004281c0((int)param_1);
      *(float *)(iVar6 + 0x74) = fStack_44;
    }
  }
LAB_004327cf:
  iVar6 = param_1[0x16];
  iVar9 = FUN_004281c0((int)param_1);
  *(uint *)(iVar9 + 0x20) = (uint)(iVar6 == 0);
  return;
}


