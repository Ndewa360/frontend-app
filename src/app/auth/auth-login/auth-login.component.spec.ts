import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Store } from '@ngxs/store';
import { throwError } from 'rxjs';
import { AuthLoginComponent } from './auth-login.component';
import { configureSmokeTest } from '../../../testing/component-smoke';

describe('AuthLoginComponent', () => {
  let fixture: ComponentFixture<AuthLoginComponent>;
  let component: AuthLoginComponent;

  beforeEach(async () => {
    await configureSmokeTest(AuthLoginComponent, { standalone: true });
    fixture = TestBed.createComponent(AuthLoginComponent);
    component = fixture.componentInstance;
  });

  const submit = (login: string, status: number) => {
    component.ngOnInit();
    jest.spyOn(TestBed.inject(Store), 'dispatch').mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
    component.formGroup.setValue({ email: login, password: 'Secret#1234' });
    component.onSubmit();
  };

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('accepte un numéro comme une adresse, et affiche un mot de passe faux', () => {
    submit('698295368', 401);
    expect(TestBed.inject(Store).dispatch).toHaveBeenCalled();
    expect(component.error).toContain('PHONE_AUTH.LOGIN_WRONG');
    expect(component.waittingResponse).toBe(false);
  });

  it.each([['awa@exemple.com', { email: 'awa@exemple.com', expired: 'true' }], ['698295368', { expired: 'true' }]])(
    'adresse non confirmée : %s mène à la page de confirmation', (login, queryParams) => {
      const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      submit(login, 406);
      expect(navigate).toHaveBeenCalledWith([expect.stringContaining('/auth/askto-valid-email')], { queryParams });
    });
});
