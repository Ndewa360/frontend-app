import { Action, Selector, State, StateContext, createSelector } from "@ngxs/store";
import { ContractModel } from "./contract.model";
import { Injectable } from "@angular/core";
import { ContractAction } from "./contract.actions";
import { ContractService } from "./contract.service";
// import { ToastrService } from "ngx-toastr";
import { of, throwError } from "rxjs";
import { catchError, tap } from "rxjs/operators";
import { UtilsString } from "../../utils";
import { TranslateService } from "@ngx-translate/core";
import { ToastrService } from "ngx-toastr";

export class ContractStateModel {
    contracts:{locationId:string,pdf:string}[]
    loadingContract:boolean
    initLoadingState:'NO_LOADED'|'LOADING'|'LOADED';
}


@State<ContractStateModel>({
    name: "contracts",
    defaults:{
        loadingContract:false,
        contracts:[],
        initLoadingState:'NO_LOADED',
    }
})
@Injectable()
export class ContractState{
   
    constructor(
        private _contractsService:ContractService,
        private _toastrService:ToastrService,
        private _translate:TranslateService,
    ){}

    @Selector()
    static selectStateLoading(state:ContractStateModel)
    {
        return state.loadingContract
    }

    @Selector()
    static selectStateInitLoading(state:ContractStateModel)
    {
        return state.initLoadingState
    }
    @Selector()
    static selectStateContracts(state:ContractStateModel)
    {
        return state.contracts
    }

    
    static selectStateContractByLocationId(locationId)
    {
        return createSelector([ContractState],(state)=>{
            if(!locationId) return null;
            let data=state.contracts.find((u)=>u.locationId==locationId)
            if(data) return data
            return null;
        })
    
    }


    @Action(ContractAction.Logout)
    logout(ctx:StateContext<ContractStateModel>)
    {
        ctx.setState({
            loadingContract:false,
            contracts:[],
            initLoadingState:'NO_LOADED',
        })
    }
    
    @Action(ContractAction.ResetAllState)
    resetAllState(ctx:StateContext<ContractStateModel>)
    {
        ctx.setState({
            loadingContract:false,
            contracts:[],
            initLoadingState:'NO_LOADED',
        })
    }

   

    @Action(ContractAction.FetchContract)
    fetchContract(ctx:StateContext<ContractStateModel>,{locationId}:ContractAction.FetchContract)
    {
        const state = ctx.getState();
        let index = state.contracts.findIndex((u)=>u.locationId==locationId);

        if(index>-1) return of(true);

        ctx.patchState({
            loadingContract:true
        })

        return this._contractsService.getContract(locationId).pipe(
            tap(
                result => {
                    if ((result as { templateUnavailable?: boolean }).templateUnavailable) {
                        this._toastrService.warning(this._translate.instant('CONTRACT_VIEWER.TEMPLATE_UNAVAILABLE'), 'Ndewa360°', { timeOut: 10000 });
                    }
                    ctx.patchState({
                        loadingContract:false,
                        contracts:[...state.contracts, {pdf:result.data,locationId}]
                    })
                }
            ),
            catchError((error) => {
                ctx.patchState({ loadingContract: false });
                return throwError(error);
            })
        )
    }

    @Action(ContractAction.SetContract)
    setContract(ctx: StateContext<ContractStateModel>, action: ContractAction.SetContract) {
        const state = ctx.getState();
        const { locationId, pdf } = action.payload;

        // Supprimer l'ancien contrat pour cette location s'il existe
        const filteredContracts = state.contracts.filter(c => c.locationId !== locationId);

        // Ajouter le nouveau contrat (seulement si le PDF n'est pas vide)
        if (pdf) {
            ctx.patchState({
                contracts: [...filteredContracts, { locationId, pdf }]
            });
        } else {
            // Si PDF vide, juste supprimer l'ancien
            ctx.patchState({
                contracts: filteredContracts
            });
        }
    }

    @Action(ContractAction.RemoveContract)
    removeContract(ctx: StateContext<ContractStateModel>, action: ContractAction.RemoveContract) {
        const state = ctx.getState();
        const filteredContracts = state.contracts.filter(c => c.locationId !== action.locationId);

        ctx.patchState({
            contracts: filteredContracts
        });
    }
}