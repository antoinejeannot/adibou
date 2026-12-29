// ==== FUN_00427ad0 @ 00427ad0

/* WARNING: Globals starting with '_' overlap smaller symbols at the same address */

void __fastcall FUN_00427ad0(int *param_1)

{
  float fVar1;
  float fVar2;
  float fVar3;
  bool bVar4;
  float fVar5;
  int iVar6;
  float10 fVar7;
  
  (**(code **)(*param_1 + 0xc))();
  fVar7 = FUN_00428230((int)param_1);
  fVar3 = _DAT_004760e8;
  fVar1 = (float)fVar7;
  fVar2 = *(float *)param_1[0x20];
  switch(param_1[0x19]) {
  case 0:
    if (fVar2 <= _DAT_004760e8) {
      if ((fVar2 < _DAT_004760e8) &&
         (fVar2 = (float)param_1[0x1d] * fVar1 + fVar2, _DAT_004760f0 < fVar2)) {
        param_1[0x17] = 0;
        fVar2 = fVar3;
      }
    }
    else {
      fVar2 = fVar2 - (float)param_1[0x1c] * fVar1;
      if (fVar2 < _DAT_004760ec) {
        param_1[0x17] = 0;
        fVar2 = fVar3;
      }
    }
    break;
  case 1:
    if (fVar2 <= (float)param_1[0x1e]) {
      if (_DAT_004760e8 <= fVar2) {
        fVar2 = (float)param_1[0x1a] * fVar1 + fVar2;
        if (param_1[0x21] == 1) {
          if ((float)param_1[0x1e] * _DAT_004760f4 < fVar2) {
            fVar2 = (float)param_1[0x1e] * _DAT_004760f4;
          }
        }
        else if ((float)param_1[0x1e] < fVar2) {
          fVar2 = (float)param_1[0x1e];
        }
      }
      else {
        fVar2 = (float)param_1[0x1b] * fVar1 + fVar2;
      }
    }
    else {
      fVar2 = fVar2 - (float)param_1[0x1a] * fVar1;
    }
    break;
  case 2:
  case 3:
    if (fVar2 <= _DAT_004760e8) {
      if ((fVar2 < _DAT_004760e8) &&
         (fVar2 = (float)param_1[0x1b] * fVar1 + fVar2, _DAT_004760f0 < fVar2)) goto LAB_00427c3c;
    }
    else {
      fVar2 = fVar2 - (float)param_1[0x1b] * fVar1;
      if (fVar2 < _DAT_004760ec) {
LAB_00427c3c:
        param_1[0x17] = 0;
        param_1[0x19] = 0;
        fVar2 = fVar3;
      }
    }
  }
  *(float *)param_1[0x20] = fVar2;
  fVar3 = _DAT_004760e8;
  iVar6 = param_1[0x10];
  if (iVar6 == 0) {
    if ((float)param_1[0x17] <= _DAT_004760e8) {
      if (((float)param_1[0x17] < _DAT_004760e8) &&
         (fVar5 = (float)param_1[0x15] * fVar1 + (float)param_1[0x17], param_1[0x17] = (int)fVar5,
         fVar3 < fVar5)) goto LAB_00427e89;
    }
    else {
      fVar3 = (float)param_1[0x17] - (float)param_1[0x15] * fVar1;
      bVar4 = fVar3 < _DAT_004760e8;
      param_1[0x17] = (int)fVar3;
      if (bVar4) goto LAB_00427e89;
    }
  }
  else {
    if (iVar6 == 1) {
      if (((float)param_1[0x17] == _DAT_004760e8) || (param_1[0x11] == 0)) {
        param_1[0x14] = (int)(fVar1 * _DAT_004760fc * (float)param_1[0x15]);
        param_1[0x11] = 1;
        param_1[0x17] = (int)((fVar1 * (float)param_1[0x15] + (float)param_1[0x12]) * fVar1);
        goto LAB_00427e8f;
      }
      if (_DAT_004760e8 <= (float)param_1[0x17]) {
        fVar3 = (float)param_1[0x14];
        param_1[0x14] = (int)(fVar1 * _DAT_004760fc * (float)param_1[0x14]);
        param_1[0x17] = (int)((fVar1 * fVar3 + (float)param_1[0x12]) * fVar1 + (float)param_1[0x17])
        ;
        if ((float)param_1[0x16] <= (float)param_1[0x17]) {
          param_1[0x14] = 0;
          param_1[0x17] = param_1[0x16];
        }
        param_1[0x11] = 1;
        goto LAB_00427e8f;
      }
      fVar3 = (float)param_1[0x12] * fVar1 +
              ((float)param_1[0x17] - (float)param_1[0x17] * _DAT_004760f8);
      param_1[0x17] = (int)fVar3;
      if (fVar3 < (float)param_1[0x13]) {
        param_1[0x11] = 1;
        goto LAB_00427e8f;
      }
    }
    else {
      if (iVar6 != 2) goto LAB_00427e8f;
      if (((float)param_1[0x17] == _DAT_004760e8) || (param_1[0x11] == 0)) {
        fVar3 = (float)param_1[0x15] * _DAT_004760fc;
        param_1[0x11] = 2;
        param_1[0x14] = (int)fVar3;
        param_1[0x17] = (int)-((fVar1 * (float)param_1[0x15] + (float)param_1[0x12]) * fVar1);
        goto LAB_00427e8f;
      }
      if ((float)param_1[0x17] <= _DAT_004760e8) {
        fVar3 = fVar1 * _DAT_004760fc;
        param_1[0x17] =
             (int)((float)param_1[0x17] -
                  (fVar1 * (float)param_1[0x14] + (float)param_1[0x12]) * fVar1);
        param_1[0x14] = (int)(fVar3 * (float)param_1[0x14]);
        if (-(float)param_1[0x16] < (float)param_1[0x17]) {
          param_1[0x11] = 2;
        }
        else {
          param_1[0x17] = (int)-(float)param_1[0x16];
          param_1[0x14] = 0;
          param_1[0x11] = 2;
        }
        goto LAB_00427e8f;
      }
      fVar3 = ((float)param_1[0x17] - (float)param_1[0x17] * _DAT_004760f8) -
              (float)param_1[0x12] * fVar1;
      param_1[0x17] = (int)fVar3;
      if ((float)param_1[0x13] < fVar3) {
        param_1[0x11] = 2;
        goto LAB_00427e8f;
      }
    }
LAB_00427e89:
    param_1[0x17] = 0;
  }
  param_1[0x11] = 0;
LAB_00427e8f:
  if (param_1[0x18] == 0) {
    VxMoveable::Translate
              (*(VxMoveable **)(param_1[0xf] + 0x80),0.0,0.0,fVar2 * fVar1,
               *(VxMoveable **)(param_1[0xf] + 0x80));
  }
  else {
    param_1[0x18] = 0;
  }
  fVar2 = (float)param_1[0x17];
  VxMoveable::Rotate(*(VxMoveable **)(param_1[0xf] + 0x80),0.0,1.0,0.0,fVar1 * fVar2,
                     *(VxMoveable **)(param_1[0xf] + 0x80));
  iVar6 = FUN_004281d0((int)param_1);
  *(float *)(*(int *)(iVar6 + 0x38) + 0xc4) = -(fVar1 * fVar2);
  *(float *)(param_1[0xf] + 0x74) = (float)param_1[0x17] / (float)param_1[0x16];
  return;
}


